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
import {
  JOHN_DOE,
  conditionOf,
  grantUntil,
  grantsInOrder,
  queriedBy,
  requestOf,
  requestsInOrder,
} from "./given/member-views.js";
import { MemberViews } from "../../../src/api/views/member-views.js";

describe("MemberViews should", () => {
  it("list the requests a person made, the last submitted first", () => {
    expect(
      requestsInOrder(requestOf("first", 10n), requestOf("third", 30n), requestOf("second", 20n)),
    ).toEqual(["third", "second", "first"]);
  });

  it("list the grants a person holds, the soonest to end first", () => {
    expect(
      grantsInOrder(grantUntil("last", 30n), grantUntil("soon", 10n), grantUntil("next", 20n)),
    ).toEqual(["soon", "next", "last"]);
  });

  it("follow the changes of the items their queries read, and of no others", () => {
    const requests = MemberViews.requestsOf(JOHN_DOE);
    const grants = MemberViews.grantsOf(JOHN_DOE);
    const catalog = MemberViews.catalog();

    expect(conditionOf(requests)).toEqual({ column: "requester", value: JOHN_DOE });
    expect(queriedBy(requests)).toEqual(conditionOf(requests));
    expect(conditionOf(grants)).toEqual({ column: "grantee", value: JOHN_DOE });
    expect(queriedBy(grants)).toEqual(conditionOf(grants));
    expect(conditionOf(catalog)).toBeUndefined();
    expect(queriedBy(catalog)).toBeUndefined();
  });
});
