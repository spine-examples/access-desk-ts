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
import type { EqualityCondition } from "@spine-event-engine/client-web";
import { AnyPacker } from "@spine-event-engine/core";
import type { Query, QueryResponse } from "@spine-event-engine/proto/client";

/** An item of a list, known by its identifier. */
export type LiveItem = Message & {
  readonly id?: (Message & { readonly uuid: string }) | undefined;
};

/** A list a page shows and keeps up to date, and how to read its items. */
export interface LiveList<Item extends LiveItem> {
  /** The kind of the items. */
  readonly schema: GenMessage<Item>;
  /** The query of every item of the list. */
  readonly query: Query;
  /** The condition the query sets on the items, or nothing when it reads all of them. */
  readonly condition?: EqualityCondition;
  /** Orders two items as the page lists them. */
  readonly compare: (left: Item, right: Item) => number;
}

/** The items of a list, as they were last read or changed. */
export interface LiveListValue<Item> {
  /** The items, or `undefined` until they are read. */
  readonly items: readonly Item[] | undefined;
  /** The moment the items last arrived, or `undefined` until they did. */
  readonly arrivedAt: Date | undefined;
  /**
   * Whether the last read of the items failed.
   *
   * The items stay as an earlier read or change left them, so they may be out
   * of date until a read succeeds.
   */
  readonly failed: boolean;
}

/** The changed items of a list, by their UUIDs. An item that left the list is `undefined`. */
export type ItemChanges<Item> = ReadonlyMap<string, Item | undefined>;

/** The lists pages show, and the items of them. */
export const LiveLists = {
  /** Reads the items of a list from the answer to its query, in the order the page lists them. */
  itemsOf<Item extends LiveItem>(list: LiveList<Item>, response: QueryResponse): readonly Item[] {
    const items = response.message
      .map((entry) =>
        entry.state === undefined ? undefined : AnyPacker.tryUnpack(entry.state, list.schema),
      )
      .filter((item) => item !== undefined);
    return sorted(list, items);
  },

  /** Applies changes to the items of a list, keeping the order the page lists them in. */
  applyChanges<Item extends LiveItem>(
    list: LiveList<Item>,
    items: readonly Item[],
    changes: ItemChanges<Item>,
  ): readonly Item[] {
    const kept = items.filter((item) => !changes.has(uuidOf(item)));
    const changed = [...changes.values()].filter((item) => item !== undefined);
    return sorted(list, [...kept, ...changed]);
  },
};

/** Sorts items as the page lists them, those it does not tell apart by their identifiers. */
function sorted<Item extends LiveItem>(
  list: LiveList<Item>,
  items: readonly Item[],
): readonly Item[] {
  return items.toSorted(
    (left, right) => list.compare(left, right) || uuidOf(left).localeCompare(uuidOf(right)),
  );
}

/** Finds the UUID of an item. */
function uuidOf(item: LiveItem): string {
  return item.id?.uuid ?? "";
}
