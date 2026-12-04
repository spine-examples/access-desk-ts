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

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { BrowserAuthRoute } from "@spine-event-engine/server/browser";
import type { OAuthApplication } from "../providers.js";
import {
  REFUSED,
  UNAUTHENTICATED,
  UNAVAILABLE,
  type Answer,
  type Route,
  type Session,
} from "./route.js";

/**
 * Creates the endpoints for getting access at Google to an organization's
 * Google Workspace.
 *
 * @param route Creates an endpoint.
 * @param authorization The authorization at Google.
 */
export function googleAccessRoutes(
  route: Route,
  authorization: GoogleWorkspaceAuthorization,
): BrowserAuthRoute[] {
  return [
    /**
     * Starts getting the access to the Google Workspace of the session's
     * organization.
     *
     * Needs the session of a person in an organization. Send
     * `{ codeChallenge }`, as `/auth/external/start` takes it.
     *
     * Answers `200` with `{ authorizationUrl }`. Answers `401` without a
     * session, and `403` for a person who belongs to no organization, or a
     * missing `codeChallenge`.
     */
    route("/auth/google/access/start", (body, session) => {
      if (session === undefined) {
        return Promise.resolve(UNAUTHENTICATED);
      }
      const { codeChallenge } = body;
      const authorizing = authorizingOf(session);
      if (authorizing === undefined || typeof codeChallenge !== "string") {
        return Promise.resolve(REFUSED);
      }
      const authorizationUrl = authorization.start(authorizing, codeChallenge);
      return Promise.resolve<Answer>([200, { authorizationUrl }]);
    }),

    /**
     * Finishes getting the access with Google's answer, and answers with the access.
     *
     * Needs a session of the person who started it, in the same organization.
     * Send `{ state, code, codeVerifier }`, as `/auth/external/complete` takes
     * them.
     *
     * Answers `200` with `{ accessToken }`, or with `{ missing }`, the scopes
     * Google did not grant. Answers `401` without a session, and `403` when
     * getting the access was never started or was already finished, when the
     * secret does not match, or when Google granted it for another account.
     * Answers `503` when Google could not be reached or limited how often it
     * is asked, and getting the access starts again.
     */
    route("/auth/google/access/complete", async (body, session) => {
      if (session === undefined) {
        return UNAUTHENTICATED;
      }
      const { state, code, codeVerifier } = body;
      const authorizing = authorizingOf(session);
      if (
        authorizing === undefined ||
        typeof state !== "string" ||
        typeof code !== "string" ||
        typeof codeVerifier !== "string"
      ) {
        return REFUSED;
      }
      const access = await authorization.finish(state, code, codeVerifier, authorizing);
      switch (access.kind) {
        case "refused":
          return REFUSED;
        case "unavailable":
          return UNAVAILABLE;
        case "not granted":
          return [200, { missing: access.missing }];
        case "granted":
          return [200, { accessToken: access.accessToken }];
      }
    }),
  ];
}

/** Finds the person a session stands for, in the organization they belong to. */
function authorizingOf(session: Session): Authorizing | undefined {
  const { person, organization } = session;
  if (organization === undefined) {
    return undefined;
  }
  return { person: person.id.uuid, email: person.email.value, organization: organization.value };
}

/** The addresses of Google's OAuth 2.0 server. */
export interface GoogleOAuthEndpoints {
  /** The page where a person grants access. */
  readonly authorization: string;
  /** The endpoint that exchanges a code for the access. */
  readonly token: string;
}

/** The addresses of Google's own OAuth 2.0 server. */
export const GOOGLE_OAUTH: GoogleOAuthEndpoints = {
  authorization: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
};

/** The scopes that name the account granting the access. */
const ACCOUNT_SCOPES: readonly string[] = ["openid", "email"];

/**
 * The read-only scopes a reading of a Workspace needs: the users, the groups,
 * and their members, of the Directory API; and the shared drives with their
 * members, of the Drive API.
 */
const READING_SCOPES: readonly string[] = [
  "https://www.googleapis.com/auth/admin.directory.user.readonly",
  "https://www.googleapis.com/auth/admin.directory.group.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
];

/** The issuers of Google's ID tokens. */
const GOOGLE_ISSUERS: ReadonlySet<string> = new Set([
  "https://accounts.google.com",
  "accounts.google.com",
]);

/** The time a person has to grant the access at Google. */
const PENDING_MS = 10 * 60 * 1000; // 10 minutes.

/** The longest the exchange of a code for the access takes, in milliseconds. */
const EXCHANGE_MS = 10_000;

/** The setup of the authorization of Google Workspace reading. */
export interface GoogleWorkspaceAuthorizationOptions {
  /** The registration of Access Desk with Google. */
  readonly application: OAuthApplication;
  /** The HTTPS address of the page Google sends the person back to. */
  readonly callbackUri: string;
  /** The addresses of Google's OAuth 2.0 server. Google's own when left out. */
  readonly endpoints?: GoogleOAuthEndpoints;
}

/** A person who lets the import of their organization read its Workspace. */
export interface Authorizing {
  /** The identifier of the person. */
  readonly person: string;
  /** The email address the person signed in with. */
  readonly email: string;
  /** The identifier of the organization. */
  readonly organization: string;
}

/** The access to a Google Workspace that Google granted. */
export interface AccessGranted {
  readonly kind: "granted";
  /** The access, read-only, for about an hour. */
  readonly accessToken: string;
}

/** The access Google granted without some of the scopes a reading needs. */
export interface AccessNotGranted {
  readonly kind: "not granted";
  /** The scopes not granted. */
  readonly missing: readonly string[];
}

/**
 * The answer at Google that is not taken: unknown, used, expired, of another
 * person or organization, of another browser, or of another Google account.
 */
export interface AccessRefused {
  readonly kind: "refused";
}

/**
 * The answer at Google that could not be exchanged, as Google could not be
 * reached or limited how often it is asked.
 */
export interface AccessUnavailable {
  readonly kind: "unavailable";
}

/** The outcome of a person's answer at Google. */
export type WorkspaceAccess = AccessGranted | AccessNotGranted | AccessRefused | AccessUnavailable;

/** An authorization under way, from the start until Google's answer. */
interface Pending extends Authorizing {
  /** The challenge of the secret the browser that started keeps, as PKCE has it. */
  readonly browserChallenge: string;
  /** The secret the code is exchanged with, as PKCE has it. */
  readonly verifier: string;
  /** The value Google's ID token must carry. */
  readonly nonce: string;
  /** The time the authorization ends, in milliseconds since the epoch. */
  readonly expiresAt: number;
}

/**
 * The authorization at Google that lets the import of an organization read
 * its Google Workspace once.
 */
export class GoogleWorkspaceAuthorization {
  /** The registration of Access Desk with Google. */
  readonly #application: OAuthApplication;
  /** The address of the page Google sends the person back to. */
  readonly #callbackUri: string;
  /** The addresses of Google's OAuth 2.0 server. */
  readonly #endpoints: GoogleOAuthEndpoints;
  /** The authorizations under way, by the digest of their `state`. */
  readonly #pending = new Map<string, Pending>();

  /**
   * @param options The registration of Access Desk with Google, and the page
   *   Google sends the person back to.
   */
  constructor(options: GoogleWorkspaceAuthorizationOptions) {
    this.#application = options.application;
    this.#callbackUri = options.callbackUri;
    this.#endpoints = options.endpoints ?? GOOGLE_OAUTH;
  }

  /**
   * Starts an authorization.
   *
   * @param authorizing The person, and their organization.
   * @param browserChallenge The SHA-256, in base64url without padding, of a
   *   secret the browser keeps.
   * @returns The address at Google to send the person to.
   */
  start(authorizing: Authorizing, browserChallenge: string): string {
    const now = Date.now();
    for (const [digest, pending] of this.#pending) {
      if (pending.expiresAt <= now) {
        this.#pending.delete(digest);
      }
    }
    const state = secret();
    const verifier = secret();
    const nonce = secret();
    this.#pending.set(digestOf(state), {
      ...authorizing,
      browserChallenge,
      verifier,
      nonce,
      expiresAt: now + PENDING_MS,
    });
    const address = new URL(this.#endpoints.authorization);
    const parameters: Record<string, string> = {
      response_type: "code",
      client_id: this.#application.clientId,
      redirect_uri: this.#callbackUri,
      scope: [...ACCOUNT_SCOPES, ...READING_SCOPES].join(" "),
      state,
      nonce,
      code_challenge: digestOf(verifier),
      code_challenge_method: "S256",
      access_type: "online",
      include_granted_scopes: "false",
      login_hint: authorizing.email,
    };
    for (const [name, value] of Object.entries(parameters)) {
      address.searchParams.set(name, value);
    }
    return address.href;
  }

  /**
   * Takes Google's answer, and exchanges its code for the access.
   *
   * The answer is taken once, within 10 minutes of the start, for the person,
   * organization, and browser that started it. The access must be of the Google account
   * the person signed in with, with every scope a reading needs.
   *
   * @param state The `state` Google sent back.
   * @param code The code Google sent back.
   * @param browserVerifier The secret whose SHA-256 was sent at the start.
   * @param authorizing The person who brings the answer,
   *   and their organization.
   * @returns The access, the scopes not granted, or a refusal.
   */
  async finish(
    state: string,
    code: string,
    browserVerifier: string,
    authorizing: Authorizing,
  ): Promise<WorkspaceAccess> {
    const digest = digestOf(state);
    const pending = this.#pending.get(digest);
    this.#pending.delete(digest);
    if (
      pending === undefined ||
      pending.expiresAt <= Date.now() ||
      pending.person !== authorizing.person ||
      pending.organization !== authorizing.organization ||
      !sameText(digestOf(browserVerifier), pending.browserChallenge)
    ) {
      return { kind: "refused" };
    }
    const answer = await this.#exchange(code, pending.verifier);
    if (answer === "refused" || answer === "unavailable") {
      return { kind: answer };
    }
    const { accessToken, scope, idToken } = answer;
    if (!this.#isOfAccount(idToken, pending)) {
      console.warn("Google granted the access of a Google account other than the one signed in.");
      return { kind: "refused" };
    }
    const granted = new Set(scope.split(" "));
    const missing = READING_SCOPES.filter((required) => !granted.has(required));
    if (missing.length > 0) {
      return { kind: "not granted", missing };
    }
    return { kind: "granted", accessToken };
  }

  /**
   * Exchanges a code for the access, or tells apart a code Google refused from
   * a Google that could not be reached.
   */
  async #exchange(
    code: string,
    verifier: string,
  ): Promise<{ accessToken: string; scope: string; idToken: string } | "refused" | "unavailable"> {
    let answer: Record<string, unknown>;
    try {
      const response = await fetch(this.#endpoints.token, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          accept: "application/json",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          code_verifier: verifier,
          client_id: this.#application.clientId,
          client_secret: this.#application.clientSecret,
          redirect_uri: this.#callbackUri,
        }),
        signal: AbortSignal.timeout(EXCHANGE_MS),
      });
      if (response.status === 408 || response.status === 429 || response.status >= 500) {
        console.warn(`Google answered the exchange of a code with ${response.status.toString()}.`);
        return "unavailable";
      }
      if (!response.ok) {
        const refusal: unknown = await response.json().catch(() => undefined);
        const reason =
          typeof refusal === "object" && refusal !== null
            ? String((refusal as { error?: unknown }).error)
            : "an answer that is not JSON";
        console.warn(
          `Google answered the exchange of a code with ${response.status.toString()}: ${reason}.`,
        );
        return "refused";
      }
      answer = (await response.json()) as Record<string, unknown>;
    } catch (error) {
      console.warn(
        "Google did not exchange the code for the access.",
        error instanceof Error ? error.name : typeof error,
      );
      return "unavailable";
    }
    const { access_token: accessToken, scope, id_token: idToken } = answer;
    if (
      typeof accessToken !== "string" ||
      typeof scope !== "string" ||
      typeof idToken !== "string"
    ) {
      return "refused";
    }
    return { accessToken, scope, idToken };
  }

  /**
   * Checks that an ID token names the Google account the person signed in with.
   *
   * The token comes straight from Google's token endpoint over TLS, in answer
   * to the client secret, so Google's signature on it needs no checking.
   */
  #isOfAccount(idToken: string, pending: Pending): boolean {
    const claims = claimsOf(idToken);
    if (claims === undefined) {
      return false;
    }
    const { iss, aud, nonce, exp, email, email_verified: verified } = claims;
    return (
      typeof iss === "string" &&
      GOOGLE_ISSUERS.has(iss) &&
      (aud === this.#application.clientId ||
        (Array.isArray(aud) && aud.includes(this.#application.clientId))) &&
      nonce === pending.nonce &&
      typeof exp === "number" &&
      exp * 1000 > Date.now() &&
      (verified === true || verified === "true") &&
      typeof email === "string" &&
      email.toLowerCase() === pending.email.toLowerCase()
    );
  }
}

/** Makes up a secret of 256 random bits, in base64url. */
function secret(): string {
  return randomBytes(32).toString("base64url");
}

/** Compares two texts in a time that does not tell where they differ. */
function sameText(one: string, other: string): boolean {
  const first = Buffer.from(one);
  const second = Buffer.from(other);
  return first.length === second.length && timingSafeEqual(first, second);
}

/** Computes the SHA-256 of a text, in base64url. */
function digestOf(text: string): string {
  return createHash("sha256").update(text).digest("base64url");
}

/** Reads the claims of an ID token. */
function claimsOf(idToken: string): Record<string, unknown> | undefined {
  const payload = idToken.split(".")[1];
  if (payload === undefined) {
    return undefined;
  }
  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof claims === "object" && claims !== null
      ? (claims as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
