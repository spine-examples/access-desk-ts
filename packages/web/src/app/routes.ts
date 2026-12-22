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

import type { RouteObject } from "react-router";
import { RequireSession } from "../features/session/require-session.js";
import { NotFoundPage } from "../pages/not-found/not-found-page.js";
import { SignInPage } from "../pages/sign-in/sign-in-page.js";
import { LoadingPage } from "./loading-page.js";
import { PageError } from "./page-error.js";
import { RouteError } from "./route-error.js";

/**
 * The pages of the application, and the paths they are at.
 *
 * - `/sign-in` signs a person in.
 * - `/` is the dashboard of a member: their access and their requests at a
 *   glance.
 * - `/catalog` lists the resources of the organization, and requests access
 *   to one.
 * - `/requests` lists the member's open requests, and cancels a pending one.
 * - `/requests/history` lists the member's requests that ended.
 * - `/access` lists the member's grants that give access now or later, and
 *   requests the extension of one.
 * - `/access/history` lists the member's grants that ended or were revoked.
 *
 * Each page of a member is loaded once its address is opened, whether or not
 * the person signed in. One that fails says so inside the frame of the
 * member's pages, so the menu still leads to the others.
 *
 * The `lazy` of a route is always a function. The router leaves the screen
 * empty when a page fails to load through an object there.
 */
export const routes: RouteObject[] = [
  {
    path: "/",
    ErrorBoundary: RouteError,
    HydrateFallback: LoadingPage,
    children: [
      { path: "sign-in", Component: SignInPage },
      {
        Component: RequireSession,
        children: [
          {
            lazy: async () => ({
              Component: (await import("./workspace-layout.js")).WorkspaceLayout,
            }),
            children: [
              {
                ErrorBoundary: PageError,
                children: [
                  {
                    index: true,
                    lazy: async () => ({
                      Component: (await import("../pages/dashboard/dashboard-page.js"))
                        .DashboardPage,
                    }),
                  },
                  {
                    path: "catalog",
                    lazy: async () => ({
                      Component: (await import("../pages/catalog/catalog-page.js")).CatalogPage,
                    }),
                  },
                  {
                    path: "requests",
                    lazy: async () => ({
                      Component: (await import("../pages/requests/requests-page.js")).RequestsPage,
                    }),
                  },
                  {
                    path: "requests/history",
                    lazy: async () => ({
                      Component: (await import("../pages/requests/requests-page.js"))
                        .RequestHistoryPage,
                    }),
                  },
                  {
                    path: "access",
                    lazy: async () => ({
                      Component: (await import("../pages/access/access-page.js")).AccessPage,
                    }),
                  },
                  {
                    path: "access/history",
                    lazy: async () => ({
                      Component: (await import("../pages/access/access-page.js")).AccessHistoryPage,
                    }),
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: "*", Component: NotFoundPage },
    ],
  },
];
