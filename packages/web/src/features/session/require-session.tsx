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

import type { ReactElement } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { OpenedPage } from "./opened-page.js";
import { useSession } from "./session-context.js";

/**
 * Renders nested routes for signed-in users and redirects others to `/sign-in`.
 *
 * The page a signed-out person opened goes to the sign-in page with them, so
 * signing in leads back to it.
 */
export function RequireSession(): ReactElement {
  const { state } = useSession();
  const { pathname, search } = useLocation();
  return state.kind === "signedIn" ? (
    <Outlet />
  ) : (
    <Navigate to="/sign-in" replace state={OpenedPage.toState(pathname + search)} />
  );
}
