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

import routes from "./records/sign-in-john-doe.json" with { type: "json" };
import { MockPace } from "./pace.js";

/** The answers to the routes, by their paths. */
const ANSWERS = new Map<string, object>(Object.entries(routes));

/** The sign-in routes of the mock of the Access Desk API. */
export const MockSignIn = {
  /**
   * Builds the answers to the routes of the Access Desk API that sign people in.
   *
   * John Doe signs in through the mock itself instead of an identity
   * provider. The token of the session is always the same, so the session
   * outlives loading the page again.
   *
   * @param pace The pauses the mock makes.
   * @returns The function that answers a request to a route.
   */
  of(pace: MockPace): (path: string, init: RequestInit) => Promise<Response> {
    return async (path, init) => {
      await MockPace.wait(pace.answer);
      if (path === "/auth/session" && !isSignedIn(init)) {
        return Response.json({ error: "not signed in" }, { status: 401 });
      }
      const answer = ANSWERS.get(path);
      if (answer === undefined) {
        return Response.json({ error: "not found" }, { status: 404 });
      }
      return Response.json(answer);
    };
  },
};

/** Checks whether a request carries the token of the session of John Doe. */
function isSignedIn(init: RequestInit): boolean {
  const { token } = routes["/auth/external/complete"];
  return new Headers(init.headers).get("authorization") === `Bearer ${token}`;
}
