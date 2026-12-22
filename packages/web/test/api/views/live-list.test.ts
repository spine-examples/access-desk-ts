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

import { describe, expect, it } from "vitest";
import { LiveLists } from "../../../src/api/views/live-list.js";
import { LIBRARY, REPOSITORIES, WAREHOUSE, answerWith, catalog, item } from "./given/live-list.js";

describe("LiveLists should", () => {
  it("read the items of a list from the answer to its query, in the order the page lists them", () => {
    const items = LiveLists.itemsOf(
      catalog(),
      answerWith(item(WAREHOUSE, "Warehouse"), item(LIBRARY, "Design library")),
    );

    expect(items.map((resource) => resource.name)).toEqual(["Design library", "Warehouse"]);
  });

  it("order the items a list does not tell apart by their identifiers", () => {
    const items = LiveLists.itemsOf(
      catalog(),
      answerWith(item(LIBRARY, "Library"), item(WAREHOUSE, "Library")),
    );

    expect(items.map((resource) => resource.id?.uuid)).toEqual([WAREHOUSE, LIBRARY]);
  });

  it("apply changes to the items, keeping the order the page lists them in", () => {
    const items = [item(LIBRARY, "Design library"), item(WAREHOUSE, "Warehouse")];
    const changes = new Map([
      [REPOSITORIES, item(REPOSITORIES, "Source repositories")],
      [WAREHOUSE, item(WAREHOUSE, "Analytics warehouse")],
      [LIBRARY, undefined],
    ]);

    expect(
      LiveLists.applyChanges(catalog(), items, changes).map((resource) => resource.name),
    ).toEqual(["Analytics warehouse", "Source repositories"]);
  });
});
