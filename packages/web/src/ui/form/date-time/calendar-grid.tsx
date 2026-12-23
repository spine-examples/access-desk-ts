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

import { useEffect, useRef, type KeyboardEvent, type ReactElement } from "react";
import { Classes } from "../../classes.js";
import { Icon } from "../../icon/icon.js";
import { CalendarDates } from "./calendar-dates.js";
import styles from "./date-time.module.css";

/** The names of the days of a week, from Monday, as the calendar heads its columns. */
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

/** Names a month and its year, such as `December 2026`. */
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });

/** Names a day in full, such as `Thursday, 17 December 2026`, for a screen reader. */
const FULL_DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** The day each key of the keyboard moves the focus to. */
const MOVES: Readonly<Record<string, (day: Date) => Date>> = {
  ArrowLeft: (day) => CalendarDates.plusDays(day, -1),
  ArrowRight: (day) => CalendarDates.plusDays(day, 1),
  ArrowUp: (day) => CalendarDates.plusDays(day, -7),
  ArrowDown: (day) => CalendarDates.plusDays(day, 7),
  PageUp: (day) => CalendarDates.plusMonths(day, -1),
  PageDown: (day) => CalendarDates.plusMonths(day, 1),
};

/** The props of the calendar of a month. */
interface CalendarGridProps {
  /** The day that holds the keyboard focus, in the month the calendar shows. */
  readonly focus: Date;
  /** The moment the field holds. */
  readonly value: Date;
  /** The moment the person picks at, for the mark of today. */
  readonly now: Date;
  /** The earliest moment that may be picked. */
  readonly earliest: Date;
  /** The latest moment that may be picked, if there is one. */
  readonly latest: Date | undefined;
  /** Moves the keyboard focus to another day, of the same month or another. */
  readonly onMove: (day: Date) => void;
  /** Picks a day. */
  readonly onPick: (day: Date) => void;
}

/**
 * Draws the calendar of a month to pick a day on, with the buttons that turn to the month before and after.
 *
 * The day that holds the keyboard focus takes it as the calendar opens and
 * as the focus moves. The arrow keys move between days, Page Up and Page
 * Down between months. Days before the earliest moment or after the latest
 * one cannot be picked, and the focus stops at the nearest day that can.
 * A button that turns the month keeps the focus, so it turns several in a
 * row, until there is no month left to turn to.
 */
export function CalendarGrid({
  focus,
  value,
  now,
  earliest,
  latest,
  onMove,
  onPick,
}: CalendarGridProps): ReactElement {
  const turns = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const month = CalendarDates.monthOf(focus);
  useEffect(() => {
    const focused = document.activeElement;
    if (turns.current?.contains(focused) === true && focused?.matches(":enabled") === true) {
      return;
    }
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-day="${CalendarDates.keyOf(focus)}"]`)
      ?.focus({ preventScroll: true });
  }, [focus]);
  const allowed = (day: Date) =>
    CalendarDates.sameDay(day, CalendarDates.within(day, earliest, latest));
  const moveTo = (day: Date) => {
    onMove(CalendarDates.within(day, earliest, latest));
  };
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = MOVES[event.key]?.(focus);
    if (next !== undefined) {
      event.preventDefault();
      moveTo(next);
    }
  };
  return (
    <>
      <div ref={turns} className={styles.month}>
        <button
          type="button"
          aria-label="The month before"
          className={styles.turn}
          disabled={month <= CalendarDates.monthOf(earliest)}
          onClick={() => {
            moveTo(CalendarDates.plusMonths(focus, -1));
          }}
        >
          <Icon name="chevronLeft" size={18} />
        </button>
        <span aria-live="polite" className={styles.monthName}>
          {MONTH.format(month)}
        </span>
        <button
          type="button"
          aria-label="The month after"
          className={styles.turn}
          disabled={latest !== undefined && month >= CalendarDates.monthOf(latest)}
          onClick={() => {
            moveTo(CalendarDates.plusMonths(focus, 1));
          }}
        >
          <Icon name="chevronRight" size={18} />
        </button>
      </div>
      <div
        ref={grid}
        role="grid"
        aria-label={MONTH.format(month)}
        className={styles.days}
        onKeyDown={move}
      >
        <div role="row" className={styles.week}>
          {WEEKDAYS.map((weekday) => (
            <span key={weekday} role="columnheader" className={styles.weekday}>
              {weekday}
            </span>
          ))}
        </div>
        {CalendarDates.weeksOf(month).map((week) => (
          <div key={CalendarDates.keyOf(week[0] ?? month)} role="row" className={styles.week}>
            {week.map((day) => {
              const picked = CalendarDates.sameDay(day, value);
              const today = CalendarDates.sameDay(day, now);
              return (
                <span key={CalendarDates.keyOf(day)} role="gridcell" aria-selected={picked}>
                  <button
                    type="button"
                    data-day={CalendarDates.keyOf(day)}
                    tabIndex={CalendarDates.sameDay(day, focus) ? 0 : -1}
                    aria-label={FULL_DAY.format(day)}
                    aria-current={today ? "date" : undefined}
                    disabled={!allowed(day)}
                    className={Classes.join(
                      styles.day,
                      day.getMonth() !== month.getMonth() && styles.outside,
                      today && styles.today,
                      picked && styles.picked,
                    )}
                    onClick={() => {
                      onPick(day);
                    }}
                  >
                    {day.getDate()}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
