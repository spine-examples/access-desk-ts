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

/** The days, months, and minutes of a calendar, in the person's time zone. */
export const CalendarDates = {
  /** Writes a part of a time or a date in two digits, such as `08`. */
  twoDigits(value: number): string {
    return String(value).padStart(2, "0");
  },

  /** Finds the start of the day of a moment. */
  dayOf(moment: Date): Date {
    return new Date(moment.getFullYear(), moment.getMonth(), moment.getDate());
  },

  /** Puts a time on the day of a moment. */
  at(day: Date, hours: number, minutes: number): Date {
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes);
  },

  /** Finds the first day of the month of a moment. */
  monthOf(moment: Date): Date {
    return new Date(moment.getFullYear(), moment.getMonth(), 1);
  },

  /** Moves a day by a number of days, keeping it at the start of a day. */
  plusDays(day: Date, days: number): Date {
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days);
  },

  /** Moves a day by a number of months, to the same day of the month or the last one it has. */
  plusMonths(day: Date, months: number): Date {
    const last = new Date(day.getFullYear(), day.getMonth() + months + 1, 0).getDate();
    return new Date(day.getFullYear(), day.getMonth() + months, Math.min(day.getDate(), last));
  },

  /** Moves a day before the earliest moment or after the latest one to the nearest day between them. */
  within(day: Date, earliest: Date, latest: Date | undefined): Date {
    const first = CalendarDates.dayOf(earliest);
    if (day < first) {
      return first;
    }
    const last = latest === undefined ? undefined : CalendarDates.dayOf(latest);
    return last !== undefined && day > last ? last : day;
  },

  /** Checks whether two moments fall on one day. */
  sameDay(left: Date, right: Date): boolean {
    return CalendarDates.keyOf(left) === CalendarDates.keyOf(right);
  },

  /** Checks whether two moments fall on one minute. */
  sameMinute(left: Date, right: Date): boolean {
    return Math.floor(left.getTime() / 60_000) === Math.floor(right.getTime() / 60_000);
  },

  /** Names a day so two moments of one day name it alike, such as `2026-12-17`. */
  keyOf(day: Date): string {
    const month = CalendarDates.twoDigits(day.getMonth() + 1);
    return `${String(day.getFullYear())}-${month}-${CalendarDates.twoDigits(day.getDate())}`;
  },

  /** Lists the six weeks a calendar of a month shows, from Monday, each as its seven days. */
  weeksOf(month: Date): readonly (readonly Date[])[] {
    const first = CalendarDates.plusDays(month, -((month.getDay() + 6) % 7));
    return Array.from({ length: 6 }, (_, week) =>
      Array.from({ length: 7 }, (_unused, day) => CalendarDates.plusDays(first, week * 7 + day)),
    );
  },
};
