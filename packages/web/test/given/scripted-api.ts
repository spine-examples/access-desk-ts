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

import { afterEach, vi } from "vitest";
import { AccessDeskApi } from "../../src/api/access-desk-api.js";

/** The answers of the routes of the Access Desk API, each a status with a body, or a promise of them. */
type Answers = Readonly<
  Record<string, readonly [number, object] | Promise<readonly [number, object]>>
>;

/** Makes the page talk to an API, until the test ends. */
export function talkTo(api: AccessDeskApi) {
  vi.spyOn(AccessDeskApi, "current", "get").mockReturnValue(api);
}

/**
 * Makes the page talk to an API that answers its routes as given, and lists what the page asks for.
 *
 * A route without an answer fails, as it does while the network is down.
 */
export function answerRoutes(answers: Answers) {
  const asked: { readonly path: string; readonly token: string | null }[] = [];
  talkTo({
    mocked: false,
    fetch: async (path, init) => {
      asked.push({ path, token: new Headers(init.headers).get("authorization") });
      const answer = answers[path];
      if (answer === undefined) {
        throw new TypeError("The network is down.");
      }
      const [status, body] = await answer;
      return new Response(JSON.stringify(body), { status });
    },
    client: () => {
      throw new Error("No test of a route opens a client.");
    },
  });
  return asked;
}

afterEach(() => {
  vi.restoreAllMocks();
});
