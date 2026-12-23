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

import { createHash } from "node:crypto";
import { expect } from "vitest";

import {
  APPLICATION_ADMINISTRATOR,
  call,
  CALLBACK,
  type Answered,
  type Running,
} from "./gateway.js";
import { ACCOUNT_PICTURE } from "./providers.js";

/** The people of the tests, by the key each is chosen with. */
export const PEOPLE = {
  ada: { email: APPLICATION_ADMINISTRATOR, name: "Ada Quinn" },
  maya: { email: "maya@acme.example", name: "Maya Chen" },
  noah: { email: "noah@acme.example", name: "Noah Reyes" },
  olivia: { email: "olivia@acme.example", name: "Olivia Park" },
};

/** The secret a browser keeps while it signs in. */
export const verifier = "v".repeat(43);
/** The fingerprint of that secret, which the browser starts a sign-in with. */
export const challenge = createHash("sha256").update(verifier).digest("base64url");

/** A person signed in through the gateway. */
export interface Signed {
  /** The token of the session the gateway gave them. */
  readonly token: string;
  /** The person's identifier. */
  readonly person: string;
  /** The email address the person is registered under. */
  readonly email: string;
  /** The person's display name. */
  readonly name: string;
}

/** Starts a sign-in through an identity provider. */
export async function start(running: Running, provider = "fake"): Promise<string> {
  const started = await call(running, "/auth/external/start", {
    provider,
    codeChallenge: challenge,
  });
  expect(started.status).toBe(200);
  const url = new URL(started.body.authorizationUrl as string);
  expect(url.pathname).toBe("/authorize");
  expect(url.searchParams.get("redirect_uri")).toBe(CALLBACK);
  return url.searchParams.get("state") ?? "";
}

/**
 * Finishes a sign-in with the provider's answer, as the page the provider
 * sent the person back to does.
 */
export function complete(
  running: Running,
  answer: {
    readonly state: string;
    readonly code: string;
    readonly provider?: string;
    readonly codeVerifier?: string;
  },
): Promise<Answered> {
  return call(running, "/auth/external/complete", {
    provider: "fake",
    codeVerifier: verifier,
    ...answer,
  });
}

/** Signs in whoever an identity provider confirms under a code, as a browser does. */
export async function signInWith(
  running: Running,
  provider: string,
  code: string,
): Promise<Signed> {
  const { status, body } = await complete(running, {
    provider,
    state: await start(running, provider),
    code,
  });
  expect(status).toBe(200);
  const signed = body.person as { id: string; email: string; name: string };
  return { token: body.token as string, person: signed.id, email: signed.email, name: signed.name };
}

/** Signs one of the people of the tests in. Their account is named by their key. */
export function signIn(running: Running, person: keyof typeof PEOPLE): Promise<Signed> {
  const { email, name } = PEOPLE[person];
  return signInWith(running, "fake", `${person}:${email}:${name}`);
}

/** Signs one of the people of the tests in, with an account that has a picture. */
export function signInPictured(running: Running, person: keyof typeof PEOPLE): Promise<Signed> {
  const { email, name } = PEOPLE[person];
  return signInWith(running, "fake", `${person}:${email}:${name}:${ACCOUNT_PICTURE}`);
}

/** Asks the gateway for the signed-in person and the organization they belong to. */
export function session(running: Running, token?: string): Promise<Answered> {
  return call(running, "/auth/session", {}, token);
}

/** Signs out. */
export function signOut(running: Running, token?: string): Promise<Answered> {
  return call(running, "/auth/sign-out", {}, token);
}
