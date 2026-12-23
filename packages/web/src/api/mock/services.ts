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

import { create } from "@bufbuild/protobuf";
import { createRouterTransport, type Transport } from "@connectrpc/connect";
import { AnyPacker } from "@spine-event-engine/core";
import { AckSchema, CommandIdSchema } from "@spine-event-engine/proto";
import {
  CommandService,
  QueryResponseSchema,
  QueryService,
  SubscriptionService,
} from "@spine-event-engine/proto/client";
import { MockPace } from "./pace.js";
import { MockResponses } from "./responses.js";
import type { MockServer } from "./server.js";
import type { MockSubscriptions } from "./subscriptions.js";

/** The Spine services of the mock of the Access Desk API. */
export const MockServices = {
  /**
   * Builds the Connect transport that carries the requests of the Spine client to the mock.
   *
   * Every record of the mock belongs to John Doe or to Acme Corp, so the
   * services do not filter what they answer with.
   *
   * @param server The records, and the work of the commands.
   * @param subscriptions The subscriptions of the pages.
   * @param pace The pauses the mock makes.
   * @returns The transport.
   */
  transport(server: MockServer, subscriptions: MockSubscriptions, pace: MockPace): Transport {
    return createRouterTransport((router) => {
      router.service(CommandService, {
        post: async ({ id, message }) => {
          await MockPace.wait(pace.answer);
          server.post(message);
          return create(AckSchema, {
            messageId: AnyPacker.pack(CommandIdSchema, id ?? create(CommandIdSchema)),
            status: MockResponses.okStatus(),
          });
        },
      });
      router.service(QueryService, {
        read: async ({ target }) => {
          await MockPace.wait(pace.answer);
          return create(QueryResponseSchema, {
            response: MockResponses.ok(),
            message: server.read(target?.type ?? "").map((state) => ({ state })),
          });
        },
      });
      router.service(SubscriptionService, {
        subscribe: async (topic) => {
          await MockPace.wait(pace.answer);
          return subscriptions.subscribe(topic);
        },
        activate: (subscription, { signal }) => subscriptions.activate(subscription, signal),
        cancel: (subscription) => {
          subscriptions.cancel(subscription);
          return MockResponses.ok();
        },
      });
    });
  },
};
