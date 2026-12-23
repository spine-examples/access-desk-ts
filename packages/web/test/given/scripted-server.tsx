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

import type { Message } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { SpineClientProvider } from "@spine-event-engine/client-react";
import {
  EventReceptor,
  StateReceptor,
  type ClientRequest,
  type ObservationHandle,
  type ObservationOptions,
  type PostAndObserveOptions,
  type Receptor,
  type SubscriptionLifecycle,
} from "@spine-event-engine/client-web";
import type { Query, QueryResponse } from "@spine-event-engine/proto/client";
import { act } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

/** A stream a test fills by hand. */
class ScriptedStream<Item> implements AsyncIterable<Item> {
  readonly #items: Item[] = [];
  #changed = Promise.withResolvers<undefined>();

  push(item: Item): void {
    this.#items.push(item);
    this.#changed.resolve(undefined);
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<Item, void, undefined> {
    for (;;) {
      for (const item of this.#items.splice(0)) {
        yield item;
      }
      await this.#changed.promise;
      this.#changed = Promise.withResolvers();
    }
  }
}

/** A subscription of a page whose changes a test brings by hand. */
class ScriptedSubscription {
  readonly lifecycle = new ScriptedStream<SubscriptionLifecycle>();
  canceled = false;

  constructor(
    readonly receptors: readonly Receptor[] = [],
    readonly options: ObservationOptions = {},
  ) {}

  activate(): Promise<void> {
    return Promise.resolve();
  }

  cancel(): Promise<void> {
    this.canceled = true;
    return Promise.resolve();
  }

  /** Moves the connection of the subscription on to a state. */
  reach(state: "connected" | "gapPossible"): void {
    this.lifecycle.push({ state, generation: 1 });
  }

  /** Stops the subscription for good, or does not let it start. */
  fail(): void {
    void this.options.onStreamingError?.(new Error("The network is down."));
  }

  /** Brings an entity as it is now to the lists of its kind. */
  bring<State extends Message>(schema: GenMessage<State>, state: State): void {
    for (const receptor of this.#watching(schema)) {
      receptor.callbacks.forEach((callback) => void callback(state));
    }
  }

  /** Takes an entity out of the lists of its kind. */
  drop(schema: GenMessage<Message>, id: Message): void {
    for (const receptor of this.#watching(schema)) {
      receptor.removals.forEach((callback) => void callback(id as never));
    }
  }

  /** Names the kinds of the entities the subscription watches, each with the columns that filter it. */
  watched(): string[] {
    return this.receptors.flatMap((receptor) => {
      const columns = receptor.conditions.map(({ field }) => field.name);
      const kinds = receptor instanceof StateReceptor ? [receptor.schema] : receptor.schemas;
      return kinds.map(({ typeName }) => [typeName, ...columns].join(" by "));
    });
  }

  /** Finds the parts of the subscription that watch entities of a kind. */
  #watching(schema: GenMessage<Message>) {
    return this.receptors.filter(
      (receptor): receptor is StateReceptor<GenMessage<Message>> =>
        receptor instanceof StateReceptor && receptor.schema.typeName === schema.typeName,
    );
  }
}

/** A command a page sent, answered by a test. */
class ScriptedPosting {
  readonly subscription = new ScriptedSubscription();
  readonly answer = Promise.withResolvers<
    Awaited<ReturnType<ClientRequest["postAndSubscribe"]>> & {
      readonly subscription?: ObservationHandle;
    }
  >();

  constructor(
    readonly command: Message,
    readonly receptors: readonly Receptor[],
    readonly options: PostAndObserveOptions,
  ) {}

  /** Accepts the command, so the page waits for its outcome. */
  accept(): void {
    this.answer.resolve({
      kind: "accepted",
      acknowledgement: { kind: "ok" },
      subscription: this.subscription,
    } as never);
  }

  /** Brings the event or rejection the command ended with. */
  end(outcome: Message): void {
    for (const receptor of this.receptors) {
      if (receptor instanceof EventReceptor) {
        receptor.callbacks.forEach((callback) => void callback(outcome, undefined));
      }
    }
  }

  /** Brings no outcome in time. */
  delay(): void {
    void this.options.onFirstUpdateTimeout?.(this.subscription);
  }

  /** Loses the connection the outcome would come through. */
  disconnect(): void {
    void this.options.onStreamingError?.(new Error("The network is down."));
  }

  /** Does not accept the command. */
  refuse(): void {
    this.answer.resolve({ kind: "refused", acknowledgement: { kind: "error" } } as never);
  }
}

/** A read of a page, answered by a test. */
interface ScriptedRead extends PromiseWithResolvers<QueryResponse> {
  /** The full name of the kind of the items the page reads. */
  readonly kind: string | undefined;
}

/** A server that answers a page only as a test tells it to. */
export class ScriptedServer {
  readonly reads: ScriptedRead[] = [];
  readonly subscriptions: ScriptedSubscription[] = [];
  readonly postings: ScriptedPosting[] = [];

  /** The scope a page sends its requests to the server through. */
  readonly request = {
    send: (query: Query) => {
      const read = Promise.withResolvers<QueryResponse>();
      this.reads.push({ ...read, kind: query.target?.type });
      return read.promise;
    },
    createSubscription: (receptors: readonly Receptor[], options: ObservationOptions) => {
      const subscription = new ScriptedSubscription(receptors, options);
      this.subscriptions.push(subscription);
      return Promise.resolve(subscription);
    },
    postAndSubscribe: (
      _schema: unknown,
      command: Message,
      receptors: readonly Receptor[],
      options: PostAndObserveOptions,
    ) => {
      const posting = new ScriptedPosting(command, receptors, options);
      this.postings.push(posting);
      return posting.answer.promise;
    },
  } as unknown as ClientRequest;
}

/** Builds the component that connects what a test shows to a server. */
export function connectedTo(request: ClientRequest) {
  return function Connected({ children }: { readonly children: ReactNode }): ReactElement {
    return <SpineClientProvider request={request}>{children}</SpineClientProvider>;
  };
}

/** Makes a change, and waits until the page has taken it in. */
export async function settle(change: () => void = () => undefined): Promise<void> {
  await act(async () => {
    change();
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
  });
}
