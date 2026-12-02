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
import { create } from "@bufbuild/protobuf";
import { vi } from "vitest";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { OrganizationMemberSchema } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import type { AccessDesk } from "../../../src/gateway/access-desk.js";
import { routing } from "../../../src/gateway/routes/route.js";
import {
  GoogleWorkspaceAuthorization,
  googleAccessRoutes,
} from "../../../src/gateway/routes/google-access-routes.js";
import { CLIENT, type FakeGoogleOAuth } from "./google-oauth.js";

/** The page Google sends the organization administrator back to. */
export const CALLBACK = "https://app.test/organization/import/google-workspace";

/** The secret the browser of the tests keeps. */
export const VERIFIER = "secret-the-browser-of-the-tests-keeps";
/** The fingerprint of that secret, which the browser starts with. */
export const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");

/** The organization administrator of the tests, as their session names them. */
export const NOAH = {
  id: "person-noah",
  attributes: { email: "noah@acme.example", name: "Noah", organization: "acme" },
};

/**
 * Creates the Google access endpoints over sessions and a desk that are
 * stand-ins, and a fake Google.
 */
export function givenGoogleAccessRoutes(
  google: FakeGoogleOAuth,
  role: OrganizationRole = OrganizationRole.ADMINISTRATOR,
) {
  const sessions = { resolve: vi.fn().mockResolvedValue({ principal: NOAH }) };
  const desk = {
    member: vi
      .fn()
      .mockResolvedValue(create(OrganizationMemberSchema, { person: { uuid: NOAH.id }, role })),
    importConfirmed: vi.fn().mockResolvedValue(false),
  };
  const authorization = new GoogleWorkspaceAuthorization({
    application: CLIENT,
    callbackUri: CALLBACK,
    endpoints: google.endpoints,
  });
  const routes = googleAccessRoutes(
    routing(["https://app.test"], sessions),
    desk as unknown as AccessDesk,
    authorization,
  );
  /** Calls an endpoint, with a session unless told otherwise. */
  const call = async (path: string, body: object, signedIn = true) => {
    const route = routes.find((candidate) => candidate.path === path);
    if (route === undefined) {
      throw new Error(`Missing route ${path}`);
    }
    const response = await route.onRequest(
      new Request(`https://gateway.test${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(signedIn ? { authorization: "Bearer token" } : {}),
        },
        body: JSON.stringify(body),
      }),
      new AbortController().signal,
    );
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  /** Asks to start getting the access, with what a browser sends unless told otherwise. */
  const askToStart = (body: object = {}, signedIn = true) =>
    call("/auth/google/access/start", { codeChallenge: CHALLENGE, ...body }, signedIn);
  /** Starts getting the access, and gives the address at Google it answered. */
  const start = async (): Promise<URL> => {
    const { body } = await askToStart();
    return new URL(String(body.authorizationUrl));
  };
  /** Has Google grant the access of an account, with every scope asked for unless told otherwise. */
  const grant = (address: URL, email = "noah@acme.example", scope?: string) => {
    google.answer = {
      scope: scope ?? address.searchParams.get("scope") ?? "",
      claims: {
        iss: "https://accounts.google.com",
        aud: CLIENT.clientId,
        nonce: address.searchParams.get("nonce"),
        exp: Math.floor(Date.now() / 1000) + 3600,
        email,
        email_verified: true,
      },
    };
  };
  /** Hands Google's answer to the gateway, as the browser that started does unless told otherwise. */
  const complete = (address: URL, body: object = {}) =>
    call("/auth/google/access/complete", {
      state: address.searchParams.get("state"),
      code: "code-from-google",
      codeVerifier: VERIFIER,
      ...body,
    });
  return { sessions, desk, askToStart, start, grant, complete };
}
