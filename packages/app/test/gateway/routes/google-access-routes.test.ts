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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";

import { CALLBACK, CHALLENGE, NOAH, givenGoogleAccessRoutes } from "../given/google-access.js";
import { ACCESS, CLIENT, FakeGoogleOAuth, READING_SCOPES } from "../given/google-oauth.js";

let google: FakeGoogleOAuth;

beforeEach(async () => {
  google = await FakeGoogleOAuth.start();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await google.stop();
});

describe("The Google access endpoints of the gateway should give the access to a Google Workspace, and", () => {
  it("send an organization administrator to Google with the read-only scopes, online, for their own account", async () => {
    const { start } = givenGoogleAccessRoutes(google);

    const address = await start();

    const asked = Object.fromEntries(address.searchParams);
    expect(asked).toMatchObject({
      response_type: "code",
      client_id: CLIENT.clientId,
      redirect_uri: CALLBACK,
      code_challenge_method: "S256",
      access_type: "online",
      include_granted_scopes: "false",
      login_hint: "noah@acme.example",
    });
    expect(asked.scope?.split(" ")).toEqual(["openid", "email", ...READING_SCOPES]);
    expect(asked.state).toMatch(/^[\w-]{43}$/);
    expect(asked.nonce).toMatch(/^[\w-]{43}$/);
    expect(asked.code_challenge).not.toBe(CHALLENGE);
  });

  it("refuse to start once the import was confirmed, so no access is granted that the import would reject", async () => {
    const { askToStart, desk } = givenGoogleAccessRoutes(google);
    desk.importConfirmed.mockResolvedValue(true);

    expect((await askToStart()).status).toBe(403);
  });

  it("refuse to start for a person who is not signed in, or not an organization administrator", async () => {
    expect((await givenGoogleAccessRoutes(google).askToStart({}, false)).status).toBe(401);
    expect(
      (await givenGoogleAccessRoutes(google, OrganizationRole.MEMBER).askToStart()).status,
    ).toBe(403);
  });

  it("refuse to start without a challenge", async () => {
    const { askToStart } = givenGoogleAccessRoutes(google);

    expect((await askToStart({ codeChallenge: undefined })).status).toBe(403);
  });

  it("exchange Google's code with the secret of the start, and give the access", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address);

    const answered = await complete(address);

    expect(answered).toEqual({ status: 200, body: { accessToken: ACCESS } });
    const [exchange] = google.exchanges;
    expect(exchange?.get("code")).toBe("code-from-google");
    expect(exchange?.get("client_secret")).toBe(CLIENT.clientSecret);
    expect(exchange?.get("redirect_uri")).toBe(CALLBACK);
    const verifier = exchange?.get("code_verifier") ?? "";
    expect(createHash("sha256").update(verifier).digest("base64url")).toBe(
      address.searchParams.get("code_challenge"),
    );
  });

  it("take Google's answer once, and only within the session that started it", async () => {
    const { start, grant, complete, sessions } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address);
    expect((await complete(address)).status).toBe(200);

    expect((await complete(address)).status).toBe(403);

    const other = await start();
    grant(other);
    sessions.resolve.mockResolvedValue({
      principal: { ...NOAH, id: "person-maya", attributes: { ...NOAH.attributes } },
    });
    expect((await complete(other)).status).toBe(403);
    expect(google.exchanges).toHaveLength(1);
  });

  it("refuse an answer from a browser that does not hold the secret the authorization started with", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address);

    expect((await complete(address, { codeVerifier: "another-secret" })).status).toBe(403);
    expect(google.exchanges).toEqual([]);
  });

  it("refuse the access of another Google account", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address, "it-admin@acme.example");

    expect((await complete(address)).status).toBe(403);
  });

  it("answer which scopes were not granted", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(
      address,
      "noah@acme.example",
      ["openid", "email", ...READING_SCOPES.slice(0, 1)].join(" "),
    );

    const answered = await complete(address);

    expect(answered).toEqual({ status: 200, body: { missing: READING_SCOPES.slice(1) } });
  });

  it("refuse to start for a person who belongs to no organization", async () => {
    const { askToStart, sessions } = givenGoogleAccessRoutes(google);
    sessions.resolve.mockResolvedValue({
      principal: { id: NOAH.id, attributes: { email: NOAH.attributes.email, name: "Noah" } },
    });

    expect((await askToStart()).status).toBe(403);
  });

  it("refuse to finish without a session, or without the state, the code, or the secret", async () => {
    const { start, grant, complete, sessions } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address);

    for (const missing of ["state", "code", "codeVerifier"]) {
      expect((await complete(address, { [missing]: undefined })).status).toBe(403);
    }
    sessions.resolve.mockResolvedValue(undefined);
    expect((await complete(address)).status).toBe(401);
    expect(google.exchanges).toEqual([]);
  });

  it("refuse to finish once the person stopped administering the organization or the import was confirmed", async () => {
    const { start, grant, complete, desk } = givenGoogleAccessRoutes(google);
    const demoted = await start();
    const confirmed = await start();
    grant(demoted);

    desk.member.mockResolvedValueOnce(undefined);
    expect((await complete(demoted)).status).toBe(403);
    desk.importConfirmed.mockResolvedValue(true);
    grant(confirmed);
    expect((await complete(confirmed)).status).toBe(403);
    expect(google.exchanges).toEqual([]);
  });

  it("refuse an answer for an authorization started in another organization", async () => {
    const { start, grant, complete, sessions } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address);
    sessions.resolve.mockResolvedValue({
      principal: { ...NOAH, attributes: { ...NOAH.attributes, organization: "globex" } },
    });

    expect((await complete(address)).status).toBe(403);
    expect(google.exchanges).toEqual([]);
  });

  it("refuse an answer that comes 10 minutes after the start", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const { start, grant, complete } = givenGoogleAccessRoutes(google);
      const address = await start();
      vi.setSystemTime(Date.now() + 10 * 60 * 1000);
      grant(address);

      expect((await complete(address)).status).toBe(403);
      expect(google.exchanges).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("take the address of the account whatever its case", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address, "Noah@ACME.example");

    expect((await complete(address)).body).toEqual({ accessToken: ACCESS });
  });

  it("refuse an ID token Google did not issue for this access", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    const changes: Record<string, unknown>[] = [
      { iss: "https://accounts.example.com" },
      { aud: "another-client" },
      { nonce: "another-nonce" },
      { exp: Math.floor(Date.now() / 1000) - 1 },
      { email_verified: false },
      { email: undefined },
    ];
    for (const change of changes) {
      const address = await start();
      grant(address);
      const answer = google.answer;
      if (answer === undefined) {
        throw new Error("Google was told no answer.");
      }
      google.answer = { ...answer, claims: { ...answer.claims, ...change } };

      expect((await complete(address)).status, JSON.stringify(change)).toBe(403);
    }
  });

  it("take an ID token for several audiences among them this application", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    const address = await start();
    grant(address);
    const answer = google.answer;
    if (answer === undefined) {
      throw new Error("Google was told no answer.");
    }
    google.answer = { ...answer, claims: { ...answer.claims, aud: ["other", CLIENT.clientId] } };

    expect((await complete(address)).status).toBe(200);
  });

  it("refuse an exchange Google answered without the scopes or the ID token", async () => {
    const { start, grant, complete } = givenGoogleAccessRoutes(google);
    for (const left of ["scope", "id_token", "access_token"]) {
      const address = await start();
      grant(address);
      const answer = google.answer;
      if (answer === undefined) {
        throw new Error("Google was told no answer.");
      }
      google.answer = { ...answer, without: [left] };

      expect((await complete(address)).status, left).toBe(403);
    }
  });

  it("refuse an answer Google did not exchange", async () => {
    const { start, complete } = givenGoogleAccessRoutes(google);
    const address = await start();

    expect((await complete(address)).status).toBe(403);
  });
});
