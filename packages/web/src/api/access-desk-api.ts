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

import { BrowserSession, Client } from "@spine-event-engine/client-web";
import { Config } from "./config.js";

/** The Access Desk API, as the page reaches it. */
export interface AccessDeskApi {
  /** Whether the API is a mock that runs in the page itself. */
  readonly mocked: boolean;

  /**
   * Sends a request to a route of the API that signs people in.
   *
   * @param path The path of the route.
   * @param init The method, the headers, and the body of the request.
   * @returns The answer of the route.
   */
  readonly fetch: (path: string, init: RequestInit) => Promise<Response>;

  /**
   * Opens a client of the Spine services of the API for one organization.
   *
   * @param tenant The ID of the organization the requests are scoped to.
   * @param session The session the requests are authenticated with.
   * @returns The client. The caller closes it.
   */
  readonly client: (tenant: string, session: BrowserSession) => Client;
}

/** The API, once the page has opened it. */
let opened: AccessDeskApi | undefined;

/** The Access Desk API the page talks to. */
export const AccessDeskApi = {
  /**
   * Opens the API before the page starts.
   *
   * In the `standalone` mode, the page runs a mock of the API in itself and
   * reads no settings. The mock loads as a separate part of the page, so
   * other builds leave it out.
   *
   * @throws Error if the page's server gives no address of the API.
   */
  async open(): Promise<void> {
    if (import.meta.env.MODE === "standalone") {
      const { MockApi } = await import("./mock/mock-api.js");
      opened = MockApi.start();
      return;
    }
    const { apiUrl } = await Config.load();
    opened = {
      mocked: false,
      fetch: (path, init) => fetch(new URL(path, apiUrl), init),
      client: (tenant, session) =>
        Client.forGrpcWeb(apiUrl, {
          tenant,
          credentials: session.credentials,
          onRequestMetadata: () => session.requestMetadata(),
        }),
    };
  },

  /**
   * The API the page talks to.
   *
   * @throws Error if the page has not opened the API yet.
   */
  get current(): AccessDeskApi {
    if (opened === undefined) {
      throw new Error("The page talks to the Access Desk API before opening it.");
    }
    return opened;
  },
};
