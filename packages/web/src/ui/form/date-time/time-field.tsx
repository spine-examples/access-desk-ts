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

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type Ref,
} from "react";
import { FieldFrame } from "../field-frame.js";
import { Icon } from "../../icon/icon.js";
import { CalendarDates } from "./calendar-dates.js";
import { TimeList } from "./time-list.js";
import styles from "./date-time.module.css";

/** The parts of a time a person types. */
type Part = "hours" | "minutes";

/** The largest value of each part of a time. */
const LARGEST: Readonly<Record<Part, number>> = { hours: 23, minutes: 59 };

/** The props of a field of the time of a moment. */
interface TimeFieldProps {
  /** The name of the field, on its outline. */
  readonly label: string;
  /** The moment the field holds. */
  readonly value: Date;
  /** The earliest moment that may be picked from the list. */
  readonly earliest: Date;
  /** The latest moment that may be picked from the list, if there is one. */
  readonly latest: Date | undefined;
  /** Whether the field is outlined as wrong. */
  readonly wrong: boolean;
  /** The ID of the error that describes the field, if there is one. */
  readonly note: string | undefined;
  /** Takes the moment typed or picked. */
  readonly onChange: (moment: Date) => void;
}

/**
 * Draws a field of the time of a moment, typed as its hours and its minutes, keeping its day.
 *
 * Each part takes digits only: a digit replaces the part, and the hours move
 * on to the minutes once they cannot grow longer. The up and down arrow keys
 * change the part, and the left and right ones move between the parts. Under
 * the field stands a list of the times of the day, every quarter of an hour,
 * scrolled to the time the field holds.
 *
 * An emptied part leaves the moment of the field as it was. The part shows its
 * digits again once the list closes, on Enter or Escape, or once the focus
 * leaves the field.
 */
export function TimeField({
  label,
  value,
  earliest,
  latest,
  wrong,
  note,
  onChange,
}: TimeFieldProps): ReactElement {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const hoursInput = useRef<HTMLInputElement>(null);
  const minutesInput = useRef<HTMLInputElement>(null);
  const [part, setPart] = useState<Part>();
  const [entry, setEntry] = useState<string>();
  const [listed, setListed] = useState(false);
  const held: Readonly<Record<Part, number>> = {
    hours: value.getHours(),
    minutes: value.getMinutes(),
  };
  const textOf = (which: Part) =>
    part === which && entry !== undefined ? entry : CalendarDates.twoDigits(held[which]);
  const hoursText = textOf("hours");
  const minutesText = textOf("minutes");
  // The part in focus stays selected, so the next digit replaces it.
  useLayoutEffect(() => {
    const input =
      part === "hours" ? hoursInput.current : part === "minutes" ? minutesInput.current : null;
    if (input !== null && document.activeElement === input) {
      input.setSelectionRange(0, input.value.length);
    }
  }, [part, hoursText, minutesText]);
  // Takes the digits typed or pasted at once one after another, so `18`, `1810`, or `18:10` all fill the time.
  const type = (which: Part, digits: string) => {
    const typed: Record<Part, number> = { ...held };
    let current = which;
    let pending = entry === "" ? undefined : entry;
    for (const char of digits) {
      const digit = Number(char);
      const largest = LARGEST[current];
      const longer = pending === undefined ? undefined : Number(pending) * 10 + digit;
      const whole = longer !== undefined && longer <= largest;
      typed[current] = whole ? longer : digit;
      pending = whole || digit * 10 > largest ? undefined : String(digit);
      if (pending === undefined && current === "hours") {
        current = "minutes";
      }
    }
    onChange(CalendarDates.at(value, typed.hours, typed.minutes));
    if (current !== which) {
      minutesInput.current?.focus();
    }
    // A part starts with nothing typed as it takes the focus, so the digit typed into it is set after.
    setEntry(pending);
    setListed(true);
  };
  const press = (which: Part, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const values = LARGEST[which] + 1;
      const step = event.key === "ArrowUp" ? 1 : values - 1;
      const next: Record<Part, number> = { ...held, [which]: (held[which] + step) % values };
      onChange(CalendarDates.at(value, next.hours, next.minutes));
      setEntry(undefined);
      setListed(true);
    } else if (which === "hours" && event.key === "ArrowRight") {
      event.preventDefault();
      minutesInput.current?.focus();
    } else if (
      which === "minutes" &&
      (event.key === "ArrowLeft" || (event.key === "Backspace" && entry === ""))
    ) {
      event.preventDefault();
      hoursInput.current?.focus();
    } else if ((event.key === "Escape" || event.key === "Enter") && listed) {
      event.preventDefault();
      setEntry(undefined);
      setListed(false);
    }
  };
  const enter = (which: Part) => {
    setPart(which);
    setEntry(undefined);
    setListed(true);
  };
  const leave = (event: FocusEvent<HTMLInputElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node && box.current?.contains(next))) {
      setPart(undefined);
      setEntry(undefined);
      setListed(false);
    }
  };
  const clear = () => {
    setEntry("");
    setListed(true);
  };
  return (
    <div ref={box} className={styles.picker}>
      <FieldFrame id={id} label={label} wrong={wrong}>
        <div
          className={styles.time}
          onMouseDown={(event) => {
            if (!(event.target instanceof HTMLInputElement)) {
              event.preventDefault();
              hoursInput.current?.focus();
            }
          }}
        >
          <span className={styles.parts}>
            <TimePart
              ref={hoursInput}
              id={id}
              label={`${label}, hours`}
              wrong={wrong}
              note={note}
              text={hoursText}
              onFocus={() => {
                enter("hours");
              }}
              onBlur={leave}
              onDigits={(digits) => {
                type("hours", digits);
              }}
              onClear={clear}
              onSeparator={() => {
                minutesInput.current?.focus();
              }}
              onKeyDown={(event) => {
                press("hours", event);
              }}
            />
            <span aria-hidden="true">:</span>
            <TimePart
              ref={minutesInput}
              label={`${label}, minutes`}
              wrong={wrong}
              note={note}
              text={minutesText}
              onFocus={() => {
                enter("minutes");
              }}
              onBlur={leave}
              onDigits={(digits) => {
                type("minutes", digits);
              }}
              onClear={clear}
              onKeyDown={(event) => {
                press("minutes", event);
              }}
            />
          </span>
          <Icon name="clock" size={18} />
        </div>
      </FieldFrame>
      {part !== undefined && listed ? (
        <TimeList
          label={`Times for the ${label.toLowerCase()}`}
          anchor={box}
          value={value}
          earliest={earliest}
          latest={latest}
          onPick={(moment) => {
            onChange(moment);
            setEntry(undefined);
            setListed(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** The props of one part of a typed time. */
interface TimePartProps {
  /** The input of the part. */
  readonly ref: Ref<HTMLInputElement>;
  /** The ID of the input, for the name of the field. */
  readonly id?: string | undefined;
  /** The words a screen reader reads for the part. */
  readonly label: string;
  /** Whether the field is outlined as wrong. */
  readonly wrong: boolean;
  /** The ID of the error that describes the field, if there is one. */
  readonly note: string | undefined;
  /** The digits the part shows. */
  readonly text: string;
  /** Takes the focus coming to the part. */
  readonly onFocus: () => void;
  /** Takes the focus leaving the part. */
  readonly onBlur: (event: FocusEvent<HTMLInputElement>) => void;
  /** Takes the digits typed or pasted into the part. */
  readonly onDigits: (digits: string) => void;
  /** Takes the part emptied. */
  readonly onClear: () => void;
  /** Takes a colon or a dot typed after the hours. */
  readonly onSeparator?: (() => void) | undefined;
  /** Takes a key pressed in the part. */
  readonly onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * Draws one part of a typed time, its hours or its minutes, in two digits.
 *
 * Only the digits typed or pasted count. A colon or a dot after the hours
 * moves on to the minutes.
 */
function TimePart({
  ref,
  id,
  label,
  wrong,
  note,
  text,
  onFocus,
  onBlur,
  onDigits,
  onClear,
  onSeparator,
  onKeyDown,
}: TimePartProps): ReactElement {
  return (
    <input
      ref={ref}
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      aria-invalid={wrong || undefined}
      aria-describedby={note}
      placeholder="––"
      className={styles.segment}
      value={text}
      onFocus={onFocus}
      onBlur={onBlur}
      onChange={(event) => {
        const typed = event.target.value;
        const native = event.nativeEvent;
        const inserted = native instanceof InputEvent && native.data !== null ? native.data : typed;
        const digits = inserted.replace(/\D/g, "");
        if (digits !== "") {
          onDigits(digits);
        } else if (typed === "") {
          onClear();
        } else if (/[:.]/.test(inserted)) {
          onSeparator?.();
        }
      }}
      onKeyDown={onKeyDown}
    />
  );
}
