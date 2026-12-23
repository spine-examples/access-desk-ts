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
import { QuickChoices } from "../../../src/features/submission/quick-choices.js";
import { DAY, FRIDAY_MORNING } from "./given/quick-choices.js";

describe("QuickChoices should", () => {
  it("offer the common lengths when the resource sets no limit", () => {
    expect(QuickChoices.lengths(undefined).map((length) => length.label)).toEqual([
      "1 hour",
      "1 day",
      "1 week",
    ]);
  });

  it("close the lengths with the longest the resource allows", () => {
    const lengths = QuickChoices.lengths(30 * DAY);
    expect(lengths.map((length) => length.label)).toEqual(["1 hour", "1 day", "1 week", "30 days"]);
    expect(lengths.at(-1)).toMatchObject({ amount: "30", unit: "days", seconds: 30 * DAY });
  });

  it("leave out the lengths longer than the resource allows", () => {
    expect(QuickChoices.lengths(2 * DAY).map((length) => length.label)).toEqual([
      "1 hour",
      "1 day",
      "2 days",
    ]);
    expect(QuickChoices.lengths(7 * DAY).map((length) => length.label)).toEqual([
      "1 hour",
      "1 day",
      "1 week",
    ]);
  });

  it("give the longest in the largest unit it fills whole", () => {
    expect(QuickChoices.lengths(90 * 60).at(-1)).toMatchObject({
      label: "1 hour 30 minutes",
      amount: "90",
      unit: "minutes",
    });
  });

  it("offer additions no longer than the room left", () => {
    expect(QuickChoices.additions(2 * DAY).map((length) => length.label)).toEqual([
      "+1 hour",
      "+1 day",
      "+2 days",
    ]);
    expect(QuickChoices.additions(30)).toEqual([]);
  });

  it("offer starts tomorrow morning and next Monday morning", () => {
    expect(QuickChoices.starts(FRIDAY_MORNING)).toEqual([
      { label: "Tomorrow 09:00", moment: new Date(2026, 11, 19, 9, 0) },
      { label: "Monday 09:00", moment: new Date(2026, 11, 21, 9, 0) },
    ]);
  });

  it("leave Monday out when it is tomorrow", () => {
    const sunday = new Date(2026, 11, 20, 15, 0);
    expect(QuickChoices.starts(sunday).map((start) => start.label)).toEqual(["Tomorrow 09:00"]);
  });

  it("offer the Monday of the next week on a Monday", () => {
    const monday = new Date(2026, 11, 21, 15, 0);
    expect(QuickChoices.starts(monday).at(-1)?.moment).toEqual(new Date(2026, 11, 28, 9, 0));
  });

  it("offer ends a length after the start", () => {
    const start = new Date(2026, 11, 18, 18, 10);
    expect(QuickChoices.ends(start, DAY)).toEqual([
      { label: "1 hour", moment: new Date(2026, 11, 18, 19, 10) },
      { label: "1 day", moment: new Date(2026, 11, 19, 18, 10) },
    ]);
  });
});
