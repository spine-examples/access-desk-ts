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

import { createContext, use, useMemo } from "react";
import type { SessionInfo } from "../../api/authentication.js";

/** An authenticated session validated by the Access Desk API. */
export interface SignedIn {
  /** Identifies an authenticated session. */
  readonly kind: "signedIn";
  /** The bearer token used for authenticated Access Desk API requests. */
  readonly token: string;
  /** The signed-in user's profile and optional organization membership. */
  readonly info: SessionInfo;
}

/**
 * The session of the browser tab.
 *
 * `signedOut` means no validated session is available and may include a
 * sign-in error to display. `signedIn` holds the validated token and user
 * information.
 */
export type SessionState = { readonly kind: "signedOut"; readonly problem?: string } | SignedIn;

/** The session state and actions exposed to React components. */
export interface SessionValue {
  /** The session of the browser tab. */
  readonly state: SessionState;
  /** Requests session revocation and clears the browser tab's session. */
  readonly signOut: () => Promise<void>;
  /** Checks whether the session still works, and signs the person out of the page if it ended. */
  readonly recheck: () => Promise<void>;
  /** Registers what to close before signing out, while the token still works. */
  readonly closeOnSignOut: (close: () => Promise<void>) => () => void;
}

/** A validated session, and the actions that end it and check it again. */
export type SignedInValue = SignedIn & Pick<SessionValue, "signOut" | "recheck">;

/** Shares session state and the sign-out action with descendant components. */
export const SessionContext = createContext<SessionValue | undefined>(undefined);

/**
 * Returns the current session state and its actions.
 *
 * @throws Error if no `SessionProvider` is above the component.
 */
export function useSession(): SessionValue {
  const value = use(SessionContext);
  if (value === undefined) {
    throw new Error("A page reads the session outside `SessionProvider`.");
  }
  return value;
}

/**
 * Returns the validated session and its actions for authenticated components.
 *
 * The value stays the same object until the session or its actions change.
 *
 * @throws Error if the component shows outside `RequireSession`.
 */
export function useSignedIn(): SignedInValue {
  const { state, signOut, recheck } = useSession();
  const signedIn = state.kind === "signedIn" ? state : undefined;
  const value = useMemo(
    () => (signedIn === undefined ? undefined : { ...signedIn, signOut, recheck }),
    [signedIn, signOut, recheck],
  );
  if (value === undefined) {
    throw new Error("A page for signed-in people shows outside `RequireSession`.");
  }
  return value;
}
