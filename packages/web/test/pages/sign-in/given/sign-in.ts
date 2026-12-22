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

import { fireEvent, screen } from "@testing-library/react";
import { openTab } from "../../../features/session/given/session.js";
import { answerRoutes } from "../../../given/scripted-api.js";
import { settle } from "../../../given/scripted-server.js";

/** Opens a page signed out, so the sign-in page offers Google, with the answers of the routes that sign in. */
export async function openSignIn(answers: Parameters<typeof answerRoutes>[0] = {}) {
  answerRoutes({
    "/auth/options": [200, { external: [{ key: "google", label: "Google" }] }],
    ...answers,
  });
  openTab({ kind: "signedOut" }, "/requests");
  await settle();
}

/** Finds the button that signs in with Google. */
export function googleButton() {
  return screen.getByRole<HTMLButtonElement>("button", { name: "Sign in with Google" });
}

/** Signs in with Google. */
export function signInWithGoogle() {
  return settle(() => {
    fireEvent.click(googleButton());
  });
}
