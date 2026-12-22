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

import { useLayoutEffect, useRef, type ReactElement, type RefObject } from "react";
import { Classes } from "../../classes.js";
import { Floating } from "../../floating/floating.js";
import type { AnchorPlacement } from "../../floating/use-anchor-position.js";
import { CalendarDates } from "./calendar-dates.js";
import styles from "./date-time.module.css";

/** The place of the list: under its field, lined up with its end. */
const UNDER_FIELD: AnchorPlacement = { side: "below", align: "end", minWidth: 160 };

/** The times of the list, every quarter of an hour of a day, in minutes from its start. */
const TIMES = Array.from({ length: 96 }, (_, quarter) => quarter * 15);

/** The props of the list of the times of a day. */
interface TimeListProps {
  /** The name of the list for a screen reader. */
  readonly label: string;
  /** The field the list belongs to. */
  readonly anchor: RefObject<HTMLElement | null>;
  /** The moment the field holds. */
  readonly value: Date;
  /** The earliest moment that may be picked. */
  readonly earliest: Date;
  /** The latest moment that may be picked, if there is one. */
  readonly latest: Date | undefined;
  /** Takes the moment picked. */
  readonly onPick: (moment: Date) => void;
}

/**
 * Draws the list of the times of a day under its field, every quarter of an hour.
 *
 * The list scrolls to the time the field holds, or to the first quarter
 * after it. A press on the list leaves the focus in the field.
 */
export function TimeList({
  label,
  anchor,
  value,
  earliest,
  latest,
  onPick,
}: TimeListProps): ReactElement {
  const list = useRef<HTMLDivElement>(null);
  const held = value.getHours() * 60 + value.getMinutes();
  useLayoutEffect(() => {
    const times = list.current;
    const next = TIMES.findIndex((minutes) => minutes >= held);
    const option = times?.children[next === -1 ? TIMES.length - 1 : next];
    if (times !== null && option instanceof HTMLElement) {
      times.scrollTop = option.offsetTop - times.clientHeight / 3;
    }
  }, [held]);
  return (
    <Floating
      anchor={anchor}
      placement={UNDER_FIELD}
      className={Classes.join(styles.popover, styles.suggestions)}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
    >
      <div ref={list} role="listbox" aria-label={label} className={styles.times}>
        {TIMES.map((minutes) => {
          const moment = CalendarDates.at(value, 0, minutes);
          return (
            <button
              key={minutes}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={minutes === held}
              disabled={moment < earliest || (latest !== undefined && moment > latest)}
              className={Classes.join(styles.option, minutes === held && styles.optionOn)}
              onClick={() => {
                onPick(moment);
              }}
            >
              {CalendarDates.twoDigits(Math.floor(minutes / 60))}:
              {CalendarDates.twoDigits(minutes % 60)}
            </button>
          );
        })}
      </div>
    </Floating>
  );
}
