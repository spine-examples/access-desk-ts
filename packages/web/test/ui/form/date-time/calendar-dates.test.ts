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
import { CalendarDates } from "../../../../src/ui/form/date-time/calendar-dates.js";

describe("CalendarDates should", () => {
  const earliest = new Date(2026, 11, 22, 13, 30);
  const latest = new Date(2027, 0, 5, 9, 0);

  it("move a day before the earliest moment to the day of that moment", () => {
    const moved = CalendarDates.within(new Date(2026, 11, 15), earliest, latest);

    expect(moved).toEqual(new Date(2026, 11, 22));
  });

  it("move a day after the latest moment to the day of that moment", () => {
    const moved = CalendarDates.within(new Date(2027, 0, 22), earliest, latest);

    expect(moved).toEqual(new Date(2027, 0, 5));
  });

  it("keep the days of the earliest and the latest moment", () => {
    const first = new Date(2026, 11, 22);
    const last = new Date(2027, 0, 5);

    expect(CalendarDates.within(first, earliest, latest)).toEqual(first);
    expect(CalendarDates.within(last, earliest, latest)).toEqual(last);
  });

  it("keep any later day when there is no latest moment", () => {
    const day = new Date(2028, 1, 29);

    expect(CalendarDates.within(day, earliest, undefined)).toEqual(day);
  });
});
