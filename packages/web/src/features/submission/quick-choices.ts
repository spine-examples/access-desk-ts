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

import { Durations, type DurationUnit } from "../../domain/time.js";
import type { QuickMoment } from "../../ui/date-time/quick-moment.js";

/** A length of access a member picks in one step, in the amount and unit the form holds. */
export interface QuickLength {
  /** The name of the length, such as `1 week`. */
  readonly label: string;
  /** The length in seconds. */
  readonly seconds: number;
  /** The amount of the length, as the form holds it. */
  readonly amount: string;
  /** The unit of the amount. */
  readonly unit: DurationUnit;
}

/** The lengths of access members ask for most. */
const COMMON: readonly QuickLength[] = [
  { label: "1 hour", seconds: 3_600, amount: "1", unit: "hours" },
  { label: "1 day", seconds: 86_400, amount: "1", unit: "days" },
  { label: "1 week", seconds: 7 * 86_400, amount: "7", unit: "days" },
];

/** The hour of the morning the quick starts begin at. */
const MORNING = 9;

/** The time and lengths a member picks in one step instead of typing them. */
export const QuickChoices = {
  /**
   * Lists the lengths of access to pick from, none longer than the longest a resource allows.
   *
   * The longest length itself closes the list when it is not one of the
   * common lengths.
   *
   * @param longest the longest access the resource allows, in seconds, or `undefined` for no limit
   * @returns the lengths, from the shortest
   */
  lengths(longest: number | undefined): readonly QuickLength[] {
    if (longest === undefined) {
      return COMMON;
    }
    const shorter = COMMON.filter((length) => length.seconds <= longest);
    return shorter.some((length) => length.seconds === longest)
      ? shorter
      : [...shorter, lengthOf(longest)];
  },

  /**
   * Lists the time to add to an access, none more than the access may still grow by.
   *
   * @param room the seconds the access may still grow by, or `undefined` for no limit
   * @returns the time to add, from the shortest, each named with a plus
   */
  additions(room: number | undefined): readonly QuickLength[] {
    const lengths = room === undefined || room >= 60 ? QuickChoices.lengths(room) : [];
    return lengths.map((length) => ({ ...length, label: `+${length.label}` }));
  },

  /**
   * Lists the starts of access to pick from: tomorrow morning and next Monday morning.
   *
   * Monday morning is left out when it is tomorrow morning.
   *
   * @param now the current moment
   * @returns the starts, from the earliest
   */
  starts(now: Date): readonly QuickMoment[] {
    const tomorrow = morningOf(now, 1);
    const monday = morningOf(now, 7 - ((now.getDay() + 6) % 7));
    return [
      { label: `Tomorrow ${clockOf(tomorrow)}`, moment: tomorrow },
      ...(monday.getTime() === tomorrow.getTime()
        ? []
        : [{ label: `Monday ${clockOf(monday)}`, moment: monday }]),
    ];
  },

  /**
   * Lists the ends of access to pick from, each a length after the start.
   *
   * @param start the start of the access
   * @param longest the longest access the resource allows, in seconds, or `undefined` for no limit
   * @returns the ends, from the earliest, each named by its length
   */
  ends(start: Date, longest: number | undefined): readonly QuickMoment[] {
    return QuickChoices.lengths(longest).map((length) => ({
      label: length.label,
      moment: new Date(start.getTime() + length.seconds * 1000),
    }));
  },
};

/** Builds a length in the largest unit it fills whole, down to whole minutes. */
function lengthOf(seconds: number): QuickLength {
  const unit: DurationUnit =
    seconds % 86_400 === 0 ? "days" : seconds % 3_600 === 0 ? "hours" : "minutes";
  const amount = Math.floor(seconds / Durations.toSeconds(1, unit));
  return {
    label: Durations.label(seconds),
    seconds: Durations.toSeconds(amount, unit),
    amount: String(amount),
    unit,
  };
}

/** Finds the morning a number of days after the day of a moment, in the person's time zone. */
function morningOf(moment: Date, days: number): Date {
  return new Date(moment.getFullYear(), moment.getMonth(), moment.getDate() + days, MORNING, 0);
}

/** Names the time of a moment, such as `09:00`. */
function clockOf(moment: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}
