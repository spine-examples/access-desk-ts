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

import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { Floating } from "../../floating/floating.js";
import type { AnchorPlacement } from "../../floating/use-anchor-position.js";
import { FieldFrame } from "../field-frame.js";
import { Icon } from "../../icon/icon.js";
import { CalendarDates } from "./calendar-dates.js";
import { CalendarGrid } from "./calendar-grid.js";
import styles from "./date-time.module.css";

/** The place of the calendar: under its field, lined up with its start, and at least as wide as a month needs. */
const CALENDAR: AnchorPlacement = { side: "below", align: "start", minWidth: 320 };

/** Names a day of this year in its field, such as `Fri 18 Dec`. */
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Names a day of another year in its field, such as `Mon 4 Jan 2027`. */
const DAY_OF_YEAR = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** The props of a field that picks the day of a moment. */
interface DayFieldProps {
  /** The name of the field, on its outline. */
  readonly label: string;
  /** The moment the field holds. */
  readonly value: Date;
  /** The earliest moment that may be picked. */
  readonly earliest: Date;
  /** The latest moment that may be picked, if there is one. */
  readonly latest: Date | undefined;
  /** The moment the person picks at. */
  readonly now: Date;
  /** Whether the field is outlined as wrong. */
  readonly wrong: boolean;
  /** The ID of the error that describes the field, if there is one. */
  readonly note: string | undefined;
  /** Takes the moment picked. */
  readonly onChange: (moment: Date) => void;
}

/**
 * Draws a field that picks a day on a calendar of a month, keeping the time of its moment.
 *
 * The calendar opens under the field and closes once a day is picked, on
 * Escape, or on a click beside it.
 */
export function DayField({
  label,
  value,
  earliest,
  latest,
  now,
  wrong,
  note,
  onChange,
}: DayFieldProps): ReactElement {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(() => CalendarDates.dayOf(value));
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const away = (event: PointerEvent) => {
      const target = event.target;
      if (
        !(target instanceof Node) ||
        (!box.current?.contains(target) && !popover.current?.contains(target))
      ) {
        setOpen(false);
      }
    };
    // Escape closes the calendar alone, not the side panel the field may stand in.
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const pick = (day: Date) => {
    const moment = CalendarDates.at(day, value.getHours(), value.getMinutes());
    onChange(
      moment < earliest ? earliest : latest !== undefined && moment > latest ? latest : moment,
    );
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div ref={box} className={styles.picker}>
      <FieldFrame id={id} label={label} wrong={wrong}>
        <button
          ref={trigger}
          id={id}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-invalid={wrong || undefined}
          aria-describedby={note}
          className={styles.trigger}
          onClick={() => {
            setFocus(CalendarDates.within(CalendarDates.dayOf(value), earliest, latest));
            setOpen((current) => !current);
          }}
        >
          <span className={styles.value}>
            {(value.getFullYear() === now.getFullYear() ? DAY : DAY_OF_YEAR).format(value)}
          </span>
          <Icon name="calendar" size={18} />
        </button>
      </FieldFrame>
      {open ? (
        <Floating
          ref={popover}
          anchor={trigger}
          placement={CALENDAR}
          role="dialog"
          aria-label={`Pick the ${label.toLowerCase()}`}
          className={styles.popover}
        >
          <CalendarGrid
            focus={focus}
            value={value}
            now={now}
            earliest={earliest}
            latest={latest}
            onMove={setFocus}
            onPick={pick}
          />
        </Floating>
      ) : null}
    </div>
  );
}
