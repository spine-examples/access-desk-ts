/*
 * Copyright 2026 CodeMatters, Lda.
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
 * except in compliance with the License. You may obtain a copy of the License at
 *
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions
 * and limitations under the License.
 */

import { OidcFlow, PersistentOidcFlowStore, type SignedSessions } from "@spine-event-engine/auth";
import { Time } from "@spine-event-engine/core/time";
import type { BrowserAuthRoute } from "@spine-event-engine/server/browser";
import { StorageGroup, type StorageFactory } from "@spine-event-engine/storage";
import { Closing } from "../../closing.js";
import type { AccessDesk } from "../access-desk.js";
import { ConfirmedIdentity, type SignInProvider } from "../providers.js";
import { REFUSED, type Route } from "./route.js";

/** An outside identity provider the gateway signs people in through. */
export interface ExternalSignIn {
  /** The provider. */
  readonly provider: SignInProvider;
  /**
   * The HTTPS address of the page the provider sends the person back to. That
   * page passes the provider's answer on to the gateway.
   */
  readonly callbackUri: string;
}

/** The sign-in endpoints, and a way to stop the sign-ins still under way. */
export interface SignInRoutes {
  /** Browser auth routes registered with BrowserServer. */
  readonly routes: BrowserAuthRoute[];
  /** Stops taking sign-ins. */
  close(): Promise<void>;
}

/** A session as the gateway hands it to the browser once a person signed in. */
interface Issued {
  /** The bearer token the browser sends with every request. */
  readonly token: string;
  /** The signed-in person the session stands for. */
  readonly person: {
    /** The person's identifier. */
    readonly id: string;
    /** The person's email address. */
    readonly email: string;
    /** The person's display name. */
    readonly name: string;
  };
  /** The identifier of the organization the session works in, or `null`. */
  readonly organization: string | null;
}

/** The storage group the sign-ins under way are kept in. */
const SIGN_INS = new StorageGroup("sign-ins");

/**
 * Creates the endpoints for signing in through an identity provider, such as Google.
 *
 * 1. The sign-in page asks which providers it may offer.
 * 2. The browser starts a sign-in with one of them.
 * 3. The provider confirms the person.
 * 4. The browser finishes the sign-in with the provider's answer.
 *
 * The gateway keeps each sign-in under way in its storage, so the browser can
 * finish it even when the gateway restarts in between.
 *
 * @param route Creates an endpoint.
 * @param desk Signs the confirmed person in.
 * @param sessions The sessions of the people who have signed in.
 * @param external The identity providers to sign people in through, by key.
 * @param storage Where the gateway keeps the sign-ins under way.
 */
export async function signInRoutes(
  route: Route,
  desk: AccessDesk,
  sessions: Pick<SignedSessions, "issue">,
  external: Readonly<Record<string, ExternalSignIn>>,
  storage: StorageFactory,
): Promise<SignInRoutes> {
  /** The sign-ins under way, kept for each outside identity provider. */
  const kept: PersistentOidcFlowStore[] = [];
  /** The sign-in flow of each outside identity provider. */
  const flows = new Map<string, OidcFlow>();
  for (const [key, { provider, callbackUri }] of Object.entries(external)) {
    const store = await PersistentOidcFlowStore.create({
      storageFactory: storage,
      group: SIGN_INS,
      flowId: key,
    });
    kept.push(store);
    flows.set(
      key,
      new OidcFlow({
        authorizationEndpoint: provider.authorizationEndpoint,
        callbackUri,
        clientId: provider.clientId,
        scopes: [...provider.scopes],
        allowedPostLoginRedirects: [callbackUri],
        provider: provider.provider,
        store,
        identityMapping: {
          // Identity knows which person the confirmed account belongs to. The
          // picture of the account stays in the session alone.
          async resolve(identity) {
            const verified = ConfirmedIdentity.personIn(provider.kind, identity);
            const person = verified === undefined ? undefined : await desk.signIn(verified);
            if (verified !== undefined && person === undefined) {
              console.warn(`Identity did not settle whose account ${provider.label} confirmed.`);
            }
            const picture = ConfirmedIdentity.pictureOf(identity);
            return person === undefined
              ? undefined
              : {
                  externalIdentity: identity,
                  principal: {
                    id: person.id.uuid,
                    attributes: {
                      email: person.email.value,
                      name: person.name,
                      ...(person.organization === undefined
                        ? {}
                        : { organization: person.organization.value }),
                      ...(picture === undefined ? {} : { picture }),
                    },
                  },
                };
          },
        },
        sessionIssuer: {
          async issue(principal) {
            const created = await sessions.issue(principal);
            return created.kind === "issued"
              ? { credential: created.credential, session: created.session }
              : undefined;
          },
        },
      }),
    );
  }

  const routes = [
    /**
     * Lists the identity providers a sign-in page may offer.
     *
     * Needs no session. Send `{}`.
     *
     * Answers `200` with `{ external: [{ key, label }] }`. `key` is what
     * `/auth/external/start` takes as `provider`, and `label` is the name to
     * show, such as "Google". An empty list means nobody can sign in.
     */
    route("/auth/options", () =>
      Promise.resolve([
        200,
        {
          external: Object.entries(external).map(([key, { provider }]) => ({
            key,
            label: provider.label,
          })),
        },
      ]),
    ),
  ];

  if (flows.size > 0) {
    routes.push(
      /**
       * Starts a sign-in through one identity provider. The page calls it when
       * the person presses a sign-in button, and then sends the browser to the
       * address it is given.
       *
       * Needs no session. Send `{ provider, codeChallenge }`.
       *
       * - `provider` is a `key` from `/auth/options`.
       * - `codeChallenge` is the SHA-256, in base64url without padding, of a
       *   secret the browser makes up and keeps. Only that browser can finish
       *   the sign-in.
       *
       * Answers `200` with `{ authorizationUrl }`, the provider's address to
       * send the person to. Answers `403` for a provider that is not set up or
       * a missing `codeChallenge`.
       */
      route("/auth/external/start", async (body) => {
        const key = typeof body.provider === "string" ? body.provider : "";
        const redirect = Object.hasOwn(external, key) ? external[key]?.callbackUri : undefined;
        const flow = flows.get(key);
        if (
          flow === undefined ||
          redirect === undefined ||
          typeof body.codeChallenge !== "string"
        ) {
          return REFUSED;
        }
        try {
          await flow.purgeExpired(Time.currentTime());
        } catch (error) {
          console.warn("The gateway could not forget the sign-ins left unfinished.", error);
        }
        const started = await flow.start({
          browserCodeChallenge: body.codeChallenge,
          postLoginRedirect: redirect,
        });
        return started.kind === "started"
          ? [200, { authorizationUrl: started.authorizationUrl }]
          : REFUSED;
      }),
      /**
       * Finishes a sign-in and gives the person a session. The page calls it
       * when the provider has sent the person back, with `code` and `state` in
       * the address.
       *
       * Needs no session. Send `{ provider, state, code, codeVerifier }`.
       *
       * - `provider` is the `key` the sign-in was started with.
       * - `state` and `code` are what the provider put in the address.
       * - `codeVerifier` is the secret whose SHA-256 was sent at the start.
       *
       * Answers `200` with `{ token, person: { id, email, name },
       * organization: null }`. Send `token` with every later request as
       * `Authorization: Bearer <token>`. The session belongs to no organization
       * yet.
       *
       * Answers `403` when the sign-in was never started or was already
       * finished, when the secret does not match, or when the provider
       * confirmed no account with a verified email address. The gateway's log
       * says which.
       */
      route("/auth/external/complete", async (body) => {
        const { provider, state, code, codeVerifier } = body;
        const flow = typeof provider === "string" ? flows.get(provider) : undefined;
        if (
          flow === undefined ||
          typeof state !== "string" ||
          typeof code !== "string" ||
          typeof codeVerifier !== "string"
        ) {
          return REFUSED;
        }
        const answered = await flow.callback({ state, code });
        const issued =
          answered.kind === "granted"
            ? await flow.exchange({ grant: answered.grant, browserCodeVerifier: codeVerifier })
            : undefined;
        if (issued?.kind !== "issued") {
          // The flow hides the reason from the browser, so the log says which step refused.
          console.warn(
            `Sign-in through ${String(provider)} was refused: ` +
              (answered.kind === "granted"
                ? `the session was not issued (${issued?.kind ?? "no answer"}).`
                : `the provider's answer was not accepted (${answered.reason}).`),
          );
          return REFUSED;
        }
        const { id, attributes } = issued.session.principal;
        const session: Issued = {
          token: issued.credential.value,
          person: { id, email: attributes?.email ?? "", name: attributes?.name ?? "" },
          organization: attributes?.organization ?? null,
        };
        return [200, session];
      }),
    );
  }

  return {
    routes,
    close: () => Closing.inOrder(...flows.values(), ...kept),
  };
}
