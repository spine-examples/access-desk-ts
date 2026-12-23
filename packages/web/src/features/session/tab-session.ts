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

import { Authentication } from "../../api/authentication.js";
import { OpenedPage } from "./opened-page.js";
import type { SessionState } from "./session-context.js";

/** Identifies the session token in this tab's `sessionStorage`. */
const STORED = "access-desk.session";

/** The problem shown when the identity provider's answer did not give a session. */
const SIGN_IN_UNFINISHED = "Signing in did not finish. Try again.";

/** The problem shown while the Access Desk API does not answer. */
export const NO_ANSWER = "Access Desk is not available right now. Reload the page to try again.";

/** The session of the browser tab, with its token kept in the tab's `sessionStorage`. */
export const TabSession = {
  /**
   * Finds the session of the tab before the page shows.
   *
   * 1. A sign-in the identity provider sent the browser back from is
   *    finished, and its token replaces the one kept. The page a signed-out
   *    person opened replaces the address the provider sent the browser back
   *    to, also after a sign-in that did not finish.
   * 2. The Access Desk API checks the token.
   * 3. A valid token is kept.
   * 4. A token the API refused is forgotten. A token it could not check is
   *    kept, so loading the page again checks it again.
   *
   * @returns The session of the tab.
   */
  async open(): Promise<SessionState> {
    const finished = await Authentication.finishSignIn();
    const issued = finished?.kind === "answered" ? finished.value : undefined;
    const unfinished = finished !== undefined && issued === undefined;
    if (finished !== undefined) {
      window.history.replaceState(null, "", OpenedPage.take());
    }
    const token = issued ?? sessionStorage.getItem(STORED) ?? undefined;
    if (token === undefined) {
      return signedOut(unfinished ? SIGN_IN_UNFINISHED : undefined);
    }
    const checked = await Authentication.session(token);
    switch (checked.kind) {
      case "answered":
        sessionStorage.setItem(STORED, token);
        return { kind: "signedIn", token, info: checked.value };
      case "refused":
        TabSession.forget();
        return signedOut(unfinished ? SIGN_IN_UNFINISHED : undefined);
      case "failed":
        sessionStorage.setItem(STORED, token);
        return signedOut(NO_ANSWER);
    }
  },

  /** Forgets the token of the tab's session. */
  forget(): void {
    sessionStorage.removeItem(STORED);
  },
};

/** Builds the state of a tab with no session, with the problem to show, if any. */
function signedOut(problem: string | undefined): SessionState {
  return problem === undefined ? { kind: "signedOut" } : { kind: "signedOut", problem };
}
