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

import { AccessDeskApi } from "./access-desk-api.js";

/** A signed-in person. */
export interface Person {
  /** The person's identifier. */
  readonly id: string;
  /** The email address the person is registered under. */
  readonly email: string;
  /** The person's display name. */
  readonly name: string;
  /** The address of the picture of the account the person signed in with, or `null`. */
  readonly picture: string | null;
}

/** The organization a session works in. */
export interface Membership {
  /** The organization's identifier. */
  readonly id: string;
  /** The organization's display name. */
  readonly name: string;
  /** The role the person holds there: `member` or `administrator`. */
  readonly role: string | null;
}

/** Who is signed in, and the organization they work in. */
export interface SessionInfo {
  /** The signed-in person. */
  readonly person: Person;
  /** The organization the session works in, or `null` when they belong to none. */
  readonly organization: Membership | null;
}

/** An identity provider people sign in through. */
export interface Provider {
  /** What the Access Desk API calls the provider. */
  readonly key: string;
  /** What to call the provider on the page. */
  readonly label: string;
}

/**
 * The answer of the Access Desk API to a request.
 *
 * `answered` carries what the API sent back. `refused` means the API turned
 * the request down, as it does for a token of no session. `failed` means no
 * answer came, or the API failed to give one, so the request may work later.
 */
export type Answer<Value> =
  | { readonly kind: "answered"; readonly value: Value }
  | { readonly kind: "refused" }
  | { readonly kind: "failed" };

/** Where the secret of a sign-in waits for the identity provider's answer. */
const VERIFIER = "access-desk.verifier";

/** Which identity provider the sign-in went to. */
const PROVIDER = "access-desk.provider";

/** The statuses the Access Desk API refuses a request with: no session, or no right to it. */
const REFUSALS: ReadonlySet<number> = new Set([401, 403]);

/** The session token and the abort signal of a request to the Access Desk API. */
interface AskOptions {
  /** The token of the session the request is made in. */
  readonly token?: string;
  /** The signal that stops the request. */
  readonly signal?: AbortSignal;
}

/** Sends a JSON POST request to the Access Desk API, and reads its answer. */
async function ask<Value>(
  path: string,
  body: object,
  { token, signal }: AskOptions = {},
): Promise<Answer<Value>> {
  try {
    const response = await AccessDeskApi.current.fetch(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
      ...(signal === undefined ? {} : { signal }),
    });
    if (REFUSALS.has(response.status)) {
      return { kind: "refused" };
    }
    return response.ok
      ? { kind: "answered", value: (await response.json()) as Value }
      : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** Authenticates people and manages their sessions through the Access Desk API. */
export const Authentication = {
  /**
   * Lists the identity providers people may sign in through.
   *
   * @param signal The signal that stops the request.
   * @returns The providers, or `undefined` when the Access Desk API does not answer.
   */
  async providers(signal?: AbortSignal): Promise<readonly Provider[] | undefined> {
    const answer = await ask<{ external: Provider[] }>(
      "/auth/options",
      {},
      signal === undefined ? {} : { signal },
    );
    return answer.kind === "answered" ? answer.value.external : undefined;
  },

  /**
   * Starts signing in through an identity provider, and sends the browser
   * there.
   *
   * The browser keeps a secret the provider's answer is finished with, so
   * only this browser can finish the sign-in.
   *
   * @returns `false` when the sign-in did not start, as the Access Desk API
   *   refused it or did not answer.
   */
  async signIn(provider: string): Promise<boolean> {
    const base64url = (bytes: Uint8Array) =>
      btoa(String.fromCharCode(...bytes))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const started = await ask<{ authorizationUrl: string }>("/auth/external/start", {
      provider,
      codeChallenge: base64url(new Uint8Array(digest)),
    });
    if (started.kind !== "answered") {
      return false;
    }
    sessionStorage.setItem(VERIFIER, verifier);
    sessionStorage.setItem(PROVIDER, provider);
    window.location.assign(started.value.authorizationUrl);
    return true;
  },

  /**
   * Finishes a sign-in the identity provider sent the browser back from.
   *
   * @returns The answer with the new session's token, or `undefined` when the
   *   browser comes back from no sign-in. The answer is `refused` also when the
   *   provider did not confirm the person, as when they canceled the sign-in.
   */
  async finishSignIn(): Promise<Answer<string> | undefined> {
    const answer = new URLSearchParams(window.location.search);
    const code = answer.get("code");
    const state = answer.get("state");
    const codeVerifier = sessionStorage.getItem(VERIFIER);
    const provider = sessionStorage.getItem(PROVIDER);
    const answered = code !== null || answer.has("error");
    if (!answered || codeVerifier === null || provider === null) {
      return undefined;
    }
    sessionStorage.removeItem(VERIFIER);
    sessionStorage.removeItem(PROVIDER);
    window.history.replaceState(null, "", window.location.pathname);
    if (code === null || state === null) {
      return { kind: "refused" };
    }
    const issued = await ask<{ token: string }>("/auth/external/complete", {
      provider,
      state,
      code,
      codeVerifier,
    });
    return issued.kind === "answered" ? { kind: "answered", value: issued.value.token } : issued;
  },

  /**
   * Reads who a session's token stands for.
   *
   * @param token The token of the session.
   * @returns The answer with the person and their organization. It is
   *   `refused` for a token of no session, and `failed` when the Access Desk
   *   API does not answer.
   */
  session(token: string): Promise<Answer<SessionInfo>> {
    return ask<SessionInfo>("/auth/session", {}, { token });
  },

  /** Ends a session. */
  async signOut(token: string): Promise<void> {
    await ask("/auth/sign-out", {}, { token });
  },
};
