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

import { timestampDate } from "@bufbuild/protobuf/wkt";
import { describe, expect, it } from "vitest";
import { Periods } from "../../src/domain/periods.js";

describe("Periods should", () => {
  it("build a period that lasts a duration from the approval", () => {
    const period = Periods.fromApproval(7_200);

    expect(period.kind.case).toBe("immediateDuration");
    expect(period.kind.case === "immediateDuration" ? period.kind.value.seconds : undefined).toBe(
      7_200n,
    );
  });

  it("build a period from a set start to a set end", () => {
    const start = new Date("2026-12-14T09:00:00Z");
    const end = new Date("2026-12-14T13:00:00Z");
    const period = Periods.scheduled(start, end);
    const value = period.kind.case === "scheduled" ? period.kind.value : undefined;

    expect(value?.start === undefined ? undefined : timestampDate(value.start)).toEqual(start);
    expect(value?.end === undefined ? undefined : timestampDate(value.end)).toEqual(end);
  });
});
