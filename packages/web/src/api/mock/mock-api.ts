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

import { Client } from "@spine-event-engine/client-web";
import type { AccessDeskApi } from "../access-desk-api.js";
import { MockPace } from "./pace.js";
import { MockRecords } from "./records.js";
import { MockServer } from "./server.js";
import { MockServices } from "./services.js";
import { MockSignIn } from "./sign-in.js";
import { MockSubscriptions } from "./subscriptions.js";

/** The mock of the Access Desk API that runs in the page itself. */
export interface MockAccessDeskApi extends AccessDeskApi {
  /** Stops the work the mock still has to do. */
  readonly close: () => void;
}

/** The mock of the Access Desk API, with the made-up records of John Doe. */
export const MockApi = {
  /**
   * Starts the mock of the Access Desk API.
   *
   * The mock answers the sign-in routes and the Spine services of the API
   * in the page. The Spine client talks to it through an in-page Connect
   * transport, as it talks to the gateway. The records live in the page, so
   * loading the page again starts them anew.
   *
   * @param pace The pauses the mock makes.
   * @returns The mock.
   */
  start(pace: MockPace = MockPace.page): MockAccessDeskApi {
    const subscriptions = new MockSubscriptions();
    const server = new MockServer(MockRecords.of(new Date()), subscriptions, pace);
    const transport = MockServices.transport(server, subscriptions, pace);
    return {
      mocked: true,
      fetch: MockSignIn.of(pace),
      client: (tenant) => Client.usingTransport({ transport }, { tenant }),
      close: () => {
        server.close();
      },
    };
  },
};
