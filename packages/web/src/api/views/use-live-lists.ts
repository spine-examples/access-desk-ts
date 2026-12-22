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

import { useSpineClient } from "@spine-event-engine/client-react";
import type { ClientRequest, Receptor } from "@spine-event-engine/client-web";
import { useCallback, useEffect, useState } from "react";
import { Observations } from "../observations.js";
import { LiveListReader } from "./live-list-reader.js";
import type { LiveItem, LiveList, LiveListValue } from "./live-list.js";

/** The kinds of the items of each list, by the names a component gives the lists. */
type ItemKinds = Readonly<Record<string, LiveItem>>;

/** The lists a component shows, by their names, and whether they are up to date. */
export interface ShownLists<Items extends ItemKinds> {
  /** The items of each list. */
  readonly lists: { readonly [Name in keyof Items]: LiveListValue<Items[Name]> };
  /**
   * Whether items already shown may be out of date.
   *
   * They may be once the subscription that brings the changes stopped, or once
   * a read of them failed.
   */
  readonly stale: boolean;
  /** Starts the subscription again, and reads the lists again. */
  readonly reconnect: () => void;
}

/** The time the subscription may take to start before the lists are read without it. */
const ACTIVATION_MS = 5_000;

/** A list with nothing read yet. */
const UNREAD: LiveListValue<never> = { items: undefined, arrivedAt: undefined, failed: false };

/**
 * Reads the lists of a component, and keeps them up to date while it shows.
 *
 * 1. One subscription to the changes of all the lists starts.
 * 2. The lists are read once it is on, since it brings no change made before.
 * 3. The subscription brings the changes as they happen.
 * 4. The lists are read again after a reconnect, or after any other gap in the
 *    changes.
 *
 * The subscription may stop for good, or never start. The lists are then read
 * all the same, and stay as they are until the page reconnects. The items stay
 * shown while a list is read again, and a failed read leaves them as they were.
 *
 * @param lists The lists to show, the same object on every render.
 * @returns The items of each list, and whether they are up to date.
 */
export function useLiveLists<Items extends ItemKinds>(lists: {
  readonly [Name in keyof Items]: LiveList<Items[Name]>;
}): ShownLists<Items> {
  const request = useSpineClient();
  const [values, setValues] = useState(() => unread(lists));
  const [stopped, setStopped] = useState(false);
  const [reconnects, setReconnects] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const readers = namesOf(lists).map(
      (name) =>
        new LiveListReader(request, lists[name], (change) => {
          setValues((shown) => ({ ...shown, [name]: change(shown[name]) }));
        }),
    );
    const read = (): void => {
      if (!signal.aborted) {
        for (const reader of readers) {
          reader.read();
        }
      }
    };
    const stop = (): void => {
      if (!signal.aborted) {
        setStopped(true);
        read();
      }
    };
    const receptors = readers.map((reader) => reader.receptor());
    observe(request, receptors, signal, read, stop).catch(stop);
    return () => {
      controller.abort();
      for (const reader of readers) {
        reader.close();
      }
    };
  }, [request, lists, reconnects]);

  const reconnect = useCallback(() => {
    setStopped(false);
    setReconnects((count) => count + 1);
  }, []);
  const isAnyOutdated = Object.values(values).some(
    ({ items, failed }) => failed && items !== undefined,
  );
  return { lists: values, stale: stopped || isAnyOutdated, reconnect };
}

/** Names the lists of a component. */
function namesOf<Lists extends object>(lists: Lists): (keyof Lists & string)[] {
  return Object.keys(lists) as (keyof Lists & string)[];
}

/** Builds the lists of a component with nothing read yet. */
function unread<Items extends ItemKinds>(lists: {
  readonly [Name in keyof Items]: LiveList<Items[Name]>;
}): ShownLists<Items>["lists"] {
  const values = namesOf(lists).map((name): [string, LiveListValue<Items[keyof Items]>] => [
    name,
    UNREAD,
  ]);
  return Object.fromEntries(values) as ShownLists<Items>["lists"];
}

/**
 * Subscribes to changes until the signal is aborted.
 *
 * @param request The scope the subscription starts in.
 * @param receptors The changes to subscribe to.
 * @param signal The signal that ends the subscription.
 * @param onGap Called each time changes may have been missed, the first connection included.
 * @param onStop Called once the subscription failed, or could not start.
 */
async function observe(
  request: ClientRequest,
  receptors: readonly Receptor[],
  signal: AbortSignal,
  onGap: () => void,
  onStop: () => void,
): Promise<void> {
  const subscription = await request.createSubscription(receptors, { onStreamingError: onStop });
  Observations.cancelOnAbort(subscription, signal);
  // `onStreamingError` is called for a failed start as well.
  subscription.activate({ activationTimeoutMs: ACTIVATION_MS }).catch(() => undefined);
  for await (const { state } of subscription.lifecycle) {
    if (state === "connected" || state === "gapPossible") {
      onGap();
    }
  }
}
