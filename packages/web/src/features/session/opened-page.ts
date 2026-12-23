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

/** Identifies, in this tab's `sessionStorage`, the page to open once a sign-in finishes. */
const OPENED = "access-desk.opened-page";

/** The state of the location of the sign-in page. */
export interface SignInLocationState {
  /** The page a signed-out person opened. */
  readonly opened: string;
}

/**
 * The page a signed-out person opened, so signing in leads back to it.
 *
 * The page goes to the sign-in page in the state of its location. Starting a
 * sign-in keeps it in the tab's `sessionStorage`, as the browser leaves for the
 * identity provider and comes back to a fresh page.
 */
export const OpenedPage = {
  /**
   * Builds the state of the sign-in page's location that carries the page a signed-out person opened.
   *
   * @param page The path of the page, with its query.
   * @returns The state, or `undefined` for the start page, as it needs no keeping.
   */
  toState(page: string): SignInLocationState | undefined {
    return page === "/" ? undefined : { opened: page };
  },

  /**
   * Reads the page a signed-out person opened from the state of the sign-in page's location.
   *
   * Only a path of this application is read, never another site.
   *
   * @param state The state of the location.
   * @returns The path of the page, or `/` when there is none.
   */
  fromState(state: unknown): string {
    const opened =
      typeof state === "object" && state !== null && "opened" in state ? state.opened : undefined;
    return typeof opened === "string" && isLocal(opened) ? opened : "/";
  },

  /** Keeps the page to open once the identity provider sends the browser back. */
  remember(page: string): void {
    if (page === "/") {
      sessionStorage.removeItem(OPENED);
    } else {
      sessionStorage.setItem(OPENED, page);
    }
  },

  /**
   * Reads and forgets the page to open once a sign-in finishes.
   *
   * Only a path of this application is read, never another site.
   *
   * @returns The path of the page, or `/` when there is none.
   */
  take(): string {
    const opened = sessionStorage.getItem(OPENED);
    sessionStorage.removeItem(OPENED);
    return opened !== null && isLocal(opened) ? opened : "/";
  },
};

/** Checks whether a page is a path of this application, not an address of another site. */
function isLocal(page: string): boolean {
  return page.startsWith("/") && !page.startsWith("//") && !page.startsWith("/\\");
}
