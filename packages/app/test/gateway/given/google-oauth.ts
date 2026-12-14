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

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import type { GoogleOAuthEndpoints } from "../../../src/gateway/routes/google-access-routes.js";

/** The client of Access Desk at the fake Google. */
export const CLIENT = { clientId: "access-desk-tests", clientSecret: "secret-of-the-tests" };

/** The access the fake Google grants. */
export const ACCESS = "access-granted-by-google";

/** The read-only scopes a reading needs. */
export const READING_SCOPES = [
  "https://www.googleapis.com/auth/admin.directory.user.readonly",
  "https://www.googleapis.com/auth/admin.directory.group.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
];

/** Builds an ID token, unsigned, as Google's token endpoint would sign it. */
export function idToken(claims: Record<string, unknown>): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "RS256" })}.${part(claims)}.signature`;
}

/** The answer of the fake Google to an exchange of a code. */
export interface TokenAnswer {
  /** The scopes granted, apart by spaces. */
  readonly scope: string;
  /** The claims of the ID token. */
  readonly claims: Record<string, unknown>;
  /** The fields the answer leaves out, such as `scope` or `id_token`. */
  readonly without?: readonly string[];
}

/** A Google OAuth 2.0 server that grants what a test tells it, on a free port of this machine. */
export class FakeGoogleOAuth {
  /** The forms of the exchanges of codes, in order. */
  readonly exchanges: URLSearchParams[] = [];
  /** The answer to the next exchanges. */
  answer: TokenAnswer | undefined;
  /**
   * The status the next exchanges fail with, as when Google is down or limits
   * how often it is asked.
   */
  down: number | undefined;
  /** Whether the next exchanges are refused with a page that is not JSON. */
  refusesWithPage = false;

  private constructor(private readonly server: Server) {}

  /** Starts a fake Google OAuth 2.0 server. */
  static async start(): Promise<FakeGoogleOAuth> {
    const server = createServer((request, response) => {
      void fake.respond(request, response);
    });
    const fake = new FakeGoogleOAuth(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return fake;
  }

  /** The addresses of the fake. */
  get endpoints(): GoogleOAuthEndpoints {
    const { port } = this.server.address() as AddressInfo;
    const origin = `http://127.0.0.1:${port.toString()}`;
    return {
      authorization: "https://accounts.google.test/o/oauth2/v2/auth",
      token: `${origin}/token`,
    };
  }

  /** Stops the fake. */
  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => {
      this.server.close(() => {
        resolve();
      });
    });
  }

  /** Answers one request. */
  private async respond(request: IncomingMessage, response: ServerResponse): Promise<void> {
    let body = "";
    for await (const chunk of request) {
      body += String(chunk);
    }
    const form = new URLSearchParams(body);
    this.exchanges.push(form);
    if (this.down !== undefined) {
      response.writeHead(this.down);
      response.end();
      return;
    }
    if (this.refusesWithPage) {
      response.writeHead(400, { "content-type": "text/html" });
      response.end("<html>Bad request</html>");
      return;
    }
    const { answer } = this;
    if (answer === undefined) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "invalid_grant" }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    const fields = Object.entries({
      access_token: ACCESS,
      token_type: "Bearer",
      expires_in: 3599,
      scope: answer.scope,
      id_token: idToken(answer.claims),
    }).filter(([name]) => !(answer.without ?? []).includes(name));
    response.end(JSON.stringify(Object.fromEntries(fields)));
  }
}
