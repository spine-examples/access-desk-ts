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

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AccessDeskApi } from "./api/access-desk-api.js";
import { routes } from "./app/routes.js";
import { SessionProvider } from "./features/session/session-provider.js";
import { TabSession } from "./features/session/tab-session.js";
import { Placeholder } from "./ui/status/placeholder.js";
import "./app/global.css";

const element = document.getElementById("root");
if (element === null) {
  throw new Error("The page has no place to show the application.");
}
try {
  await AccessDeskApi.open();
} catch (error) {
  element.textContent = "The page cannot start: it does not know where the application is.";
  throw error;
}
const root = createRoot(element);
root.render(
  <StrictMode>
    <Placeholder>Signing in…</Placeholder>
  </StrictMode>,
);
const session = await TabSession.open();
const router = createBrowserRouter(routes);
root.render(
  <StrictMode>
    <SessionProvider initial={session}>
      <RouterProvider router={router} />
    </SessionProvider>
  </StrictMode>,
);
