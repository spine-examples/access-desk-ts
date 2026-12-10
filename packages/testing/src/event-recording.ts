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

import { create, type Message, type MessageShape } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { AnyPacker, TypeUrls } from "@spine-event-engine/core";
import type { ActorContext } from "@spine-event-engine/proto";
import { TopicIdSchema, TopicSchema, TargetSchema } from "@spine-event-engine/proto/client";
import { type BlackBox, type BlackBoxScope } from "@spine-event-engine/testing";
import { expect } from "vitest";

/**
 * A live recording of one event type, delivered to a client subscription.
 *
 * A rejection is an event too. A rejection a command handler declares with
 * `@Throws` is a first-class produced signal, so it is subscribable independently
 * without a read-side consumer, just like any domain event.
 */
export interface EventRecorder<Event> {
  /** Every event received so far, in delivery order. */
  readonly received: readonly Event[];
  /** Waits until an event matching the predicate arrives, then returns it. */
  waitFor(box: BlackBox, accept?: (event: Event) => boolean): Promise<Event>;
  /** Cancels the underlying subscription. */
  cancel(): Promise<void>;
}

/** The recording of events and rejections of one bounded context, in its tests. */
export interface EventRecording {
  /**
   * Subscribes to one event type and records each delivery.
   *
   * The returned promise settles once the subscription is active. So a test
   * awaits it before triggering the event, and the subscription is in place
   * when the event is published.
   *
   * @param scope The actor scope that makes the subscription.
   * @param schema The schema of the event or the rejection to record.
   * @returns A recorder of the delivered events.
   */
  readonly recordEvents: <Schema extends GenMessage<Message>>(
    scope: BlackBoxScope,
    schema: Schema,
  ) => Promise<EventRecorder<MessageShape<Schema>>>;

  /**
   * Posts a command expected to be rejected, and returns the rejection it produced.
   *
   * Subscribes to the rejection type first, as a rejection declared with
   * `@Throws` is a produced signal that can be subscribed to. Then runs `act`,
   * and waits for the rejection. The command is acknowledged as `ok`, and the
   * rejection is published, so this is how a rejection is asserted rather than
   * through the post outcome.
   *
   * @param box The BlackBox whose eventual reads back the wait.
   * @param scope The actor scope that makes the subscription and posts the command.
   * @param schema The expected rejection schema.
   * @param act Triggers the command under test.
   * @returns The recorded rejection message.
   */
  readonly expectRejection: <Schema extends GenMessage<Message>>(
    box: BlackBox,
    scope: BlackBoxScope,
    schema: Schema,
    act: () => Promise<unknown>,
  ) => Promise<MessageShape<Schema>>;
}

/** Creates the recording of events for the tests of a bounded context. */
export const EventRecording = {
  /**
   * Binds the recording of events to the actor context of a bounded context.
   *
   * Each bounded context runs its subscriptions under an actor and a tenant of
   * its own, so the caller supplies that context. Everything else is shared.
   *
   * @param actorContext Supplies the actor and the tenant each subscription uses.
   * @returns The `recordEvents` and `expectRejection` helpers for that context.
   */
  of(actorContext: () => ActorContext): EventRecording {
    async function recordEvents<Schema extends GenMessage<Message>>(
      scope: BlackBoxScope,
      schema: Schema,
    ): Promise<EventRecorder<MessageShape<Schema>>> {
      const topic = create(TopicSchema, {
        id: create(TopicIdSchema, { value: `topic-${TypeUrls.derive(schema)}` }),
        target: [
          create(TargetSchema, {
            type: TypeUrls.derive(schema),
            criterion: { case: "includeAll", value: true },
          }),
        ],
        context: actorContext(),
      });
      const subscription = await scope.createSubscription(topic, { kind: "event" });
      const received: MessageShape<Schema>[] = [];
      void (async () => {
        for await (const delivery of subscription.updates) {
          if (delivery.kind !== "update" || delivery.update.update.case !== "eventUpdates") {
            continue;
          }
          for (const event of delivery.update.update.value.event) {
            const message =
              event.message === undefined ? undefined : AnyPacker.tryUnpack(event.message, schema);
            if (message !== undefined) {
              received.push(message);
            }
          }
        }
      })();
      await subscription.activate();

      return {
        received,
        async waitFor(box, accept = () => true) {
          const all = await box.eventually(
            () => received,
            (events) => events.some(accept),
          );
          const found = all.find(accept);
          if (found === undefined) {
            throw new Error(`No ${schema.typeName} event was recorded.`);
          }
          return found;
        },
        cancel: () => subscription.cancel(),
      };
    }

    async function expectRejection<Schema extends GenMessage<Message>>(
      box: BlackBox,
      scope: BlackBoxScope,
      schema: Schema,
      act: () => Promise<unknown>,
    ): Promise<MessageShape<Schema>> {
      const recorder = await recordEvents(scope, schema);
      try {
        const outcome = await act();
        expect(outcome).toMatchObject({ kind: "ok" });
        return await recorder.waitFor(box);
      } finally {
        await recorder.cancel();
      }
    }

    return { recordEvents, expectRejection };
  },
};
