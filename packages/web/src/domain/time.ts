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

import { timestampDate, type Timestamp } from "@bufbuild/protobuf/wkt";

/** A unit a person counts a duration of access in. */
export type DurationUnit = "minutes" | "hours" | "days";

/** A duration as a person types it into a form. */
export interface TypedDuration {
  /** The number of units, as typed. */
  readonly amount: string;
  /** The unit. */
  readonly unit: DurationUnit;
}

/** The seconds in a minute, an hour, and a day. */
const SECONDS: Readonly<Record<DurationUnit, number>> = { minutes: 60, hours: 3_600, days: 86_400 };

/** The words for one and for several of each unit. */
const WORDS: Readonly<Record<DurationUnit, readonly [string, string]>> = {
  minutes: ["minute", "minutes"],
  hours: ["hour", "hours"],
  days: ["day", "days"],
};

/** The shortest duration a person may ask for, in seconds. */
const SHORTEST = 60;

/** The lengths of access people ask for, and the time left of it. */
export const Durations = {
  /** The units a person picks from, from the shortest. */
  units: ["minutes", "hours", "days"] as readonly DurationUnit[],

  /** Counts the seconds of a duration a person gave in a unit. */
  toSeconds(amount: number, unit: DurationUnit): number {
    return Math.round(amount * SECONDS[unit]);
  },

  /** Counts the seconds of a typed duration, or nothing while it comes to less than a minute. */
  secondsOf({ amount, unit }: TypedDuration): number | undefined {
    const seconds = Durations.toSeconds(Number(amount), unit);
    return Number.isFinite(seconds) && seconds >= SHORTEST ? seconds : undefined;
  },

  /** Writes a duration the way a person types it: in the largest unit it fills whole, down to whole minutes. */
  typed(seconds: number): TypedDuration {
    const unit =
      seconds % SECONDS.days === 0 ? "days" : seconds % SECONDS.hours === 0 ? "hours" : "minutes";
    return { amount: String(Math.floor(seconds / SECONDS[unit])), unit };
  },

  /**
   * Names a duration in its two largest whole units, such as `8 hours` or
   * `1 day 6 hours`.
   */
  label(seconds: number | bigint): string {
    let left = Math.floor(Number(seconds) / 60) * 60;
    const parts: string[] = [];
    for (const unit of ["days", "hours", "minutes"] as const) {
      const count = Math.floor(left / SECONDS[unit]);
      if (count > 0 && parts.length < 2) {
        parts.push(`${String(count)} ${WORDS[unit][count === 1 ? 0 : 1]}`);
        left -= count * SECONDS[unit];
      }
    }
    return parts.length === 0 ? "less than a minute" : parts.join(" ");
  },

  /** Names the time left before a moment, such as `1 h 10 min` or `20 days`. */
  left(from: Date, to: Date): string {
    const minutes = Math.floor((to.getTime() - from.getTime()) / 60_000);
    if (minutes < 1) {
      return "less than a minute";
    }
    if (minutes >= 2 * 24 * 60) {
      return `${String(Math.floor(minutes / (24 * 60)))} days`;
    }
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) {
      return `${String(rest)} min`;
    }
    return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`;
  },
};

/** The moments of a day as the pages show them, in the person's time zone. */
export const Moments = {
  /**
   * Names a moment by its day and time.
   *
   * A moment of today says `Today`, and one of this year leaves the year out.
   */
  format(moment: Date, now: Date): string {
    return `${Moments.day(moment, now)}, ${timeOf(moment)}`;
  },

  /** Names a moment inside a sentence, such as `today, 14:50` or `19 Dec, 16:06`. */
  inSentence(moment: Date, now: Date): string {
    const text = Moments.format(moment, now);
    return text.startsWith("Today") ? `today${text.slice("Today".length)}` : text;
  },

  /** Names the day of a moment, such as `Today`, `10 Dec`, or `2 Dec 2025`. */
  day(moment: Date, now: Date): string {
    if (sameDay(moment, now)) {
      return "Today";
    }
    const sameYear = moment.getFullYear() === now.getFullYear();
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      ...(sameYear ? {} : { year: "numeric" }),
    }).format(moment);
  },

  /**
   * Names a period from its start to its end.
   *
   * A period within one day names the day once, as in `Today, 14:50 – 16:50`.
   */
  period(start: Date, end: Date, now: Date): string {
    return `${Moments.format(start, now)} – ${sameDay(start, end) ? timeOf(end) : Moments.format(end, now)}`;
  },

  /** Finds the latest of moments, leaving out the absent ones. */
  latest(first: Date, ...others: readonly (Date | undefined)[]): Date {
    return others.reduce<Date>(
      (latest, moment) => (moment !== undefined && moment > latest ? moment : latest),
      first,
    );
  },
};

/** The moments of the records, as the server sends them. */
export const Timestamps = {
  /** Finds the moment a record holds, or nothing when it is not set. */
  toDate(moment: Timestamp | undefined): Date | undefined {
    return moment === undefined ? undefined : timestampDate(moment);
  },

  /** Names the moment a record holds by its day and time, or nothing when it is not set. */
  format(moment: Timestamp | undefined, now: Date): string | undefined {
    return moment === undefined ? undefined : Moments.format(timestampDate(moment), now);
  },

  /** Counts the seconds from the epoch to a moment, or none when it is not set. */
  secondsOf(moment: Timestamp | undefined): number {
    return Number(moment?.seconds ?? 0n);
  },

  /** Finds the latest of the moments that are known. */
  latest(...moments: readonly (Timestamp | undefined)[]): Timestamp | undefined {
    return moments.reduce<Timestamp | undefined>(
      (found, moment) =>
        moment === undefined ||
        (found !== undefined && timestampDate(found).getTime() >= timestampDate(moment).getTime())
          ? found
          : moment,
      undefined,
    );
  },
};

/** Names the time of a moment, to the minute. */
function timeOf(moment: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(moment);
}

/** Checks whether two moments fall on one day in the person's time zone. */
function sameDay(first: Date, second: Date): boolean {
  return first.toDateString() === second.toDateString();
}
