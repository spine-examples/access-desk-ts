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

import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { describe, expect, it } from "vitest";
import { Durations, Moments, Timestamps } from "../../src/domain/time.js";
import { JUST_BEFORE, NOW, SOON_AFTER, minutesLater } from "./given/time.js";

describe("Durations should", () => {
  it("name a duration in its two largest whole units", () => {
    expect(Durations.label(3_600)).toBe("1 hour");
    expect(Durations.label(8 * 3_600)).toBe("8 hours");
    expect(Durations.label(30n * 86_400n)).toBe("30 days");
    expect(Durations.label(86_400 + 6 * 3_600 + 5 * 60)).toBe("1 day 6 hours");
    expect(Durations.label(90)).toBe("1 minute");
    expect(Durations.label(30)).toBe("less than a minute");
  });

  it("name the time left in hours and minutes, and in days once it is two days or more", () => {
    expect(Durations.left(NOW, minutesLater(70))).toBe("1 h 10 min");
    expect(Durations.left(NOW, minutesLater(120))).toBe("2 h");
    expect(Durations.left(NOW, minutesLater(45))).toBe("45 min");
    expect(Durations.left(NOW, minutesLater(20 * 24 * 60))).toBe("20 days");
    expect(Durations.left(NOW, minutesLater(-5))).toBe("less than a minute");
  });

  it("count the seconds of a duration given in a unit", () => {
    expect(Durations.toSeconds(2, "hours")).toBe(7_200);
    expect(Durations.toSeconds(3, "days")).toBe(259_200);
    expect(Durations.toSeconds(15, "minutes")).toBe(900);
  });

  it("write a duration as it is typed, in the largest unit it fills whole", () => {
    expect(Durations.typed(2 * 86_400)).toEqual({ amount: "2", unit: "days" });
    expect(Durations.typed(3_600)).toEqual({ amount: "1", unit: "hours" });
    expect(Durations.typed(90 * 60 + 20)).toEqual({ amount: "90", unit: "minutes" });
  });

  it("count the seconds of a typed duration, and none of less than a minute or of no number", () => {
    expect(Durations.secondsOf({ amount: "2", unit: "hours" })).toBe(7_200);
    expect(Durations.secondsOf({ amount: "1", unit: "minutes" })).toBe(60);
    for (const amount of ["", " ", "0", "-1", "abc"]) {
      expect(Durations.secondsOf({ amount, unit: "days" })).toBeUndefined();
    }
  });
});

describe("Moments should", () => {
  it("name a moment by its day, saying today for today and leaving out this year", () => {
    expect(Moments.format(new Date(2026, 11, 11, 14, 50), NOW)).toBe("Today, 14:50");
    expect(Moments.format(new Date(2026, 11, 10, 9, 0), NOW)).toBe("10 Dec, 09:00");
    expect(Moments.format(new Date(2025, 11, 11, 9, 0), NOW)).toBe("11 Dec 2025, 09:00");
  });

  it("begin today with a small letter inside a sentence", () => {
    expect(Moments.inSentence(new Date(2026, 11, 11, 14, 50), NOW)).toBe("today, 14:50");
    expect(Moments.inSentence(new Date(2026, 11, 10, 9, 0), NOW)).toBe("10 Dec, 09:00");
  });

  it("name the day once for a period within one day", () => {
    const start = new Date(2026, 11, 11, 14, 50);

    expect(Moments.period(start, new Date(2026, 11, 11, 16, 50), NOW)).toBe("Today, 14:50 – 16:50");
    expect(Moments.period(start, new Date(2027, 0, 14, 9, 0), NOW)).toBe(
      "Today, 14:50 – 14 Jan 2027, 09:00",
    );
  });

  it("find the latest of moments, leaving out the absent ones", () => {
    expect(Moments.latest(NOW, undefined, SOON_AFTER, JUST_BEFORE)).toBe(SOON_AFTER);
    expect(Moments.latest(NOW, undefined, JUST_BEFORE)).toBe(NOW);
    expect(Moments.latest(NOW)).toBe(NOW);
  });
});

describe("Timestamps should", () => {
  it("find the moment a record holds and its seconds, and neither while it is not set", () => {
    expect(Timestamps.toDate(timestampFromDate(NOW))).toEqual(NOW);
    expect(Timestamps.toDate(undefined)).toBeUndefined();
    expect(Timestamps.secondsOf(timestampFromDate(NOW))).toBe(NOW.getTime() / 1000);
    expect(Timestamps.secondsOf(undefined)).toBe(0);
  });

  it("name the moment a record holds, and nothing while it is not set", () => {
    expect(Timestamps.format(timestampFromDate(NOW), NOW)).toBe(Moments.format(NOW, NOW));
    expect(Timestamps.format(undefined, NOW)).toBeUndefined();
  });
});
