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

import { state, type ClientRequest, type Receptor } from "@spine-event-engine/client-web";
import { LiveLists, type LiveItem, type LiveList, type LiveListValue } from "./live-list.js";

/** Shows a list anew, as a change to what was shown before. */
type Show<Item> = (change: (shown: LiveListValue<Item>) => LiveListValue<Item>) => void;

/**
 * The reader of the items of one list.
 *
 * It reads them from the server, and applies the changes the subscription
 * brings. An answer may be older than a change that came after the items were
 * asked for. Such changes are applied to the answer as well, so it never hides
 * them.
 */
export class LiveListReader<Item extends LiveItem> {
  readonly #request: ClientRequest;
  readonly #list: LiveList<Item>;
  readonly #show: Show<Item>;
  /** The changes that came since the items were last asked for. */
  readonly #changes = new Map<string, Item | undefined>();
  /** Stops the last read. */
  #reading: AbortController | undefined;

  /**
   * Creates the reader of a list, with nothing read yet.
   *
   * @param request The scope the items are read through.
   * @param list The list to read.
   * @param show Shows the items once they are read or changed.
   */
  constructor(request: ClientRequest, list: LiveList<Item>, show: Show<Item>) {
    this.#request = request;
    this.#list = list;
    this.#show = show;
  }

  /** Builds the part of a subscription that brings the changes of the items. */
  receptor(): Receptor {
    const { schema, condition } = this.#list;
    const receptor = state(schema)
      .observe((item) => {
        this.#change(item.id?.uuid ?? "", item);
      })
      .whenNoLongerMatching((id: unknown) => {
        this.#change((id as NonNullable<LiveItem["id"]>).uuid, undefined);
      });
    return condition === undefined ? receptor : receptor.where(condition);
  }

  /** Shows a changed item, or takes out an item that left the list. */
  #change(uuid: string, item: Item | undefined): void {
    const arrivedAt = new Date();
    this.#changes.set(uuid, item);
    this.#show((shown) =>
      shown.items === undefined
        ? shown
        : {
            ...shown,
            items: LiveLists.applyChanges(this.#list, shown.items, new Map([[uuid, item]])),
            arrivedAt,
          },
    );
  }

  /** Reads the items anew, in place of a read still on its way. */
  read(): void {
    this.close();
    const reading = new AbortController();
    this.#reading = reading;
    this.#changes.clear();
    this.#request.send(this.#list.query, { abortOn: reading.signal }).then(
      (response) => {
        if (!reading.signal.aborted) {
          const read = LiveLists.itemsOf(this.#list, response);
          const items = LiveLists.applyChanges(this.#list, read, this.#changes);
          const arrivedAt = new Date();
          this.#show(() => ({ items, arrivedAt, failed: false }));
        }
      },
      () => {
        if (!reading.signal.aborted) {
          this.#show((shown) => ({ ...shown, failed: true }));
        }
      },
    );
  }

  /** Stops a read still on its way. */
  close(): void {
    this.#reading?.abort();
  }
}
