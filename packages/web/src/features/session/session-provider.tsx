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

import { useCallback, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Authentication } from "../../api/authentication.js";
import { SessionContext, type SessionState } from "./session-context.js";
import { TabSession } from "./tab-session.js";

/** The problem shown when the session ended while the page was open. */
const SESSION_ENDED = "Your session ended. Sign in again.";

/** The props of {@link SessionProvider}. */
interface SessionProviderProps {
  /** The session of the browser tab, as it was found before the page showed. */
  readonly initial: SessionState;
  /** The components that read the session. */
  readonly children: ReactNode;
}

/**
 * Provides the browser tab's session to descendant components.
 *
 * The session is found before the page shows, so the provider starts from
 * it. Signing out ends the session with the Access Desk API and forgets its
 * token.
 *
 * A session also ends by itself once its time is over. Checking it again then
 * signs the person out of the page and leaves the reason for the sign-in page.
 */
export function SessionProvider({ initial, children }: SessionProviderProps): ReactElement {
  const [state, setState] = useState(initial);

  /** What closes when the person signs out. */
  const closers = useRef(new Set<() => Promise<void>>());

  const closeOnSignOut = useCallback((close: () => Promise<void>) => {
    closers.current.add(close);
    return () => {
      closers.current.delete(close);
    };
  }, []);

  /**
   * Requests session revocation and clears the browser tab's session.
   *
   * What should close closes first, while the session still works, so the
   * subscriptions are canceled on the application server too. A close that
   * fails does not hold up signing out: ending the session stops every
   * subscription opened under it anyway.
   */
  const signOut = useCallback(async () => {
    if (state.kind === "signedIn") {
      await Promise.allSettled([...closers.current].map((close) => close()));
      await Authentication.signOut(state.token);
    }
    TabSession.forget();
    setState({ kind: "signedOut" });
  }, [state]);

  /**
   * Checks the session again, and forgets it once the Access Desk API refuses its token.
   *
   * A session the API could not check stays, as it may still work.
   */
  const recheck = useCallback(async () => {
    if (state.kind !== "signedIn") {
      return;
    }
    const checked = await Authentication.session(state.token);
    if (checked.kind === "refused") {
      TabSession.forget();
      setState((current) =>
        current === state ? { kind: "signedOut", problem: SESSION_ENDED } : current,
      );
    }
  }, [state]);

  const value = useMemo(
    () => ({ state, signOut, recheck, closeOnSignOut }),
    [state, signOut, recheck, closeOnSignOut],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
