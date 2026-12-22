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

import { render } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import type { SessionInfo } from "../../../../src/api/authentication.js";
import { RequireSession } from "../../../../src/features/session/require-session.js";
import {
  useSession,
  type SessionState,
  type SessionValue,
} from "../../../../src/features/session/session-context.js";
import { SessionProvider } from "../../../../src/features/session/session-provider.js";
import { SignInPage } from "../../../../src/pages/sign-in/sign-in-page.js";

/** The key the tab keeps the token of its session under. */
const STORED = "access-desk.session";

/** The person the sessions of the tests stand for, and their organization. */
export const SOMEONE: SessionInfo = {
  person: { id: "someone", email: "someone@harbor.example", name: "Someone", picture: null },
  organization: { id: "harbor-labs", name: "Harbor Labs", role: "member" },
};

/** The session of a signed-in person. */
export const SIGNED_IN: SessionState = { kind: "signedIn", token: "kept", info: SOMEONE };

/** Keeps the token of a session in the tab. */
export function keepToken(token: string) {
  sessionStorage.setItem(STORED, token);
}

/** Reads the token of the session the tab keeps. */
export function keptToken() {
  return sessionStorage.getItem(STORED);
}

/**
 * Brings the browser back from an identity provider, after the person opened a page signed out.
 *
 * The provider confirmed the person, unless its answer says otherwise.
 */
export function comeBackFromProvider(opened?: string, answer = "code=code&state=state") {
  sessionStorage.setItem("access-desk.verifier", "verifier");
  sessionStorage.setItem("access-desk.provider", "google");
  if (opened !== undefined) {
    sessionStorage.setItem("access-desk.opened-page", opened);
  }
  window.history.replaceState(null, "", `/?${answer}`);
}

/** Reads the address of the page. */
export function address() {
  return `${window.location.pathname}${window.location.search}`;
}

/** Returns the browser to the start page. */
export function leaveAddress() {
  window.history.replaceState(null, "", "/");
}

/** Opens a page for signed-in people in a tab with a session, and reads its session and location. */
export function openTab(initial: SessionState, page: string) {
  const read: { session: SessionValue | undefined } = { session: undefined };
  const Page = () => {
    read.session = useSession();
    return <h1>A page for signed-in people</h1>;
  };
  const router = createMemoryRouter(
    [
      { path: "/sign-in", Component: SignInPage },
      { Component: RequireSession, children: [{ path: "*", Component: Page }] },
    ],
    { initialEntries: [page] },
  );
  render(
    <SessionProvider initial={initial}>
      <RouterProvider router={router} />
    </SessionProvider>,
  );
  return { read, router };
}
