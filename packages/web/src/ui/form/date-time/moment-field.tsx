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

import { useId, type ReactElement } from "react";
import { FieldError } from "../field-frame.js";
import { QuickPicks } from "../quick-picks.js";
import { CalendarDates } from "./calendar-dates.js";
import { DayField } from "./day-field.js";
import type { QuickMoment } from "./quick-moment.js";
import { TimeField } from "./time-field.js";
import styles from "./date-time.module.css";

/** The props of the fields of a moment. */
interface MomentFieldProps {
  /** The name of the moment, such as `Start`. */
  readonly label: string;
  /** The moment the fields hold. */
  readonly value: Date;
  /** The earliest moment that may be picked. */
  readonly earliest: Date;
  /** The latest moment that may be picked, if there is one. */
  readonly latest?: Date | undefined;
  /** The moment the person picks at. */
  readonly now: Date;
  /** The error under the fields. */
  readonly error?: string | undefined;
  /** The moments the person picks in one step. */
  readonly quick?: readonly QuickMoment[];
  /** Takes the moment picked or typed. */
  readonly onChange: (moment: Date) => void;
}

/**
 * Draws the fields of a moment side by side: its day, picked on a calendar, and its time, typed.
 *
 * Days before the earliest moment or after the latest one cannot be
 * picked. A typed time outside them stays as typed, so the form shows its
 * error under both fields. The quick moments stand under the fields.
 */
export function MomentField({
  label,
  value,
  earliest,
  latest,
  now,
  error,
  quick = [],
  onChange,
}: MomentFieldProps): ReactElement {
  const id = useId();
  const wrong = error !== undefined;
  const note = wrong ? `${id}-note` : undefined;
  const options = quick.map((choice) => ({
    label: choice.label,
    on: CalendarDates.sameMinute(choice.moment, value),
    pick: () => {
      onChange(choice.moment);
    },
  }));
  return (
    <div className={styles.moment}>
      <div className={styles.when}>
        <DayField
          label={`${label} date`}
          value={value}
          earliest={earliest}
          latest={latest}
          now={now}
          wrong={wrong}
          note={note}
          onChange={onChange}
        />
        <TimeField
          label={`${label} time`}
          value={value}
          earliest={earliest}
          latest={latest}
          wrong={wrong}
          note={note}
          onChange={onChange}
        />
      </div>
      {error === undefined ? null : <FieldError id={note}>{error}</FieldError>}
      <QuickPicks label={`Quick ${label.toLowerCase()}s`} options={options} />
    </div>
  );
}
