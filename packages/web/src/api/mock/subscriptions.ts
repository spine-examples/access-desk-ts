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

import { create, type MessageInitShape, type MessageShape } from "@bufbuild/protobuf";
import { AnyPacker, type MessageSchema } from "@spine-event-engine/core";
import {
  SubscriptionSchema,
  SubscriptionUpdateSchema,
  type Subscription,
  type SubscriptionUpdate,
  type Topic,
} from "@spine-event-engine/proto/client";
import { MockResponses } from "./responses.js";

/** What an update of a subscription brings. */
type Brought = NonNullable<MessageInitShape<typeof SubscriptionUpdateSchema>["update"]>;

/** The subscriptions of the pages to the records and events of the mock of the Access Desk API. */
export class MockSubscriptions {
  /** The subscriptions with the updates waiting for their streams, by their IDs. */
  readonly #feeds = new Map<string, Feed>();

  /**
   * Accepts a subscription to a topic.
   *
   * @param topic The topic of the subscription.
   * @returns The accepted subscription.
   */
  subscribe(topic: Topic): Subscription {
    const id = crypto.randomUUID();
    const subscription = create(SubscriptionSchema, { id: { value: id }, topic });
    this.#feeds.set(id, new Feed(subscription));
    return subscription;
  }

  /**
   * Streams the updates of a subscription until the client stops reading.
   *
   * The stream starts with the acknowledgement of the activation.
   *
   * @param subscription The accepted subscription.
   * @param signal The signal of the client to stop reading.
   * @returns The updates of the subscription.
   */
  async *activate(
    subscription: Subscription,
    signal: AbortSignal,
  ): AsyncIterable<SubscriptionUpdate> {
    yield create(SubscriptionUpdateSchema, { subscription, response: MockResponses.ok() });
    const feed = this.#feeds.get(subscription.id?.value ?? "");
    if (feed !== undefined) {
      yield* feed.updates(signal);
    }
  }

  /**
   * Forgets a subscription the client canceled.
   *
   * @param subscription The subscription.
   */
  cancel(subscription: Subscription): void {
    this.#feeds.delete(subscription.id?.value ?? "");
  }

  /**
   * Sends a record as it is now to the subscriptions to its kind.
   *
   * @param schema The kind of the record.
   * @param state The record.
   */
  sendState<Schema extends MessageSchema>(schema: Schema, state: MessageShape<Schema>): void {
    this.#send(schema.typeName, {
      case: "entityUpdates",
      value: { update: [{ kind: { case: "state", value: AnyPacker.pack(schema, state) } }] },
    });
  }

  /**
   * Sends an event or a rejection to the subscriptions to its kind.
   *
   * @param schema The kind of the event.
   * @param event The event.
   */
  sendEvent<Schema extends MessageSchema>(schema: Schema, event: MessageInitShape<Schema>): void {
    this.#send(schema.typeName, {
      case: "eventUpdates",
      value: { event: [{ message: AnyPacker.pack(schema, create(schema, event)) }] },
    });
  }

  /** Sends an update to the subscriptions to a kind of records or events. */
  #send(kind: string, update: Brought): void {
    for (const feed of this.#feeds.values()) {
      feed.bring(kind, update);
    }
  }
}

/** The updates waiting for the stream of one subscription. */
class Feed {
  readonly #subscription: Subscription;
  readonly #waiting: SubscriptionUpdate[] = [];
  /** Wakes the stream once an update waits for it. */
  #more = Promise.withResolvers<unknown>();

  constructor(subscription: Subscription) {
    this.#subscription = subscription;
  }

  /** Adds an update for each target of the subscription that watches a kind. */
  bring(kind: string, update: Brought): void {
    this.#subscription.topic?.target.forEach((target, targetIndex) => {
      if (target.type === kind) {
        this.#waiting.push(
          create(SubscriptionUpdateSchema, {
            subscription: this.#subscription,
            response: MockResponses.ok(),
            targetIndex,
            update,
          }),
        );
      }
    });
    this.#more.resolve(undefined);
  }

  /** Streams the updates as they come, until the client stops reading. */
  async *updates(signal: AbortSignal): AsyncIterable<SubscriptionUpdate> {
    const stopped = new Promise((resolve) => {
      signal.addEventListener("abort", resolve, { once: true });
    });
    while (!signal.aborted) {
      yield* this.#waiting.splice(0);
      await Promise.race([this.#more.promise, stopped]);
      this.#more = Promise.withResolvers();
    }
  }
}
