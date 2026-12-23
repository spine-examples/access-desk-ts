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
import { Classes } from "../classes.js";
import { Icon } from "../icon/icon.js";
import { FieldFrame } from "./field-frame.js";
import { QuickPicks } from "./quick-picks.js";
import styles from "./form.module.css";

/** A duration as a person types it. */
interface DurationValue<Unit extends string> {
  /** The number of units, as typed. */
  readonly amount: string;
  /** The unit. */
  readonly unit: Unit;
}

/** A duration a person picks in one step. */
interface QuickDuration<Unit extends string> extends DurationValue<Unit> {
  /** The name of the duration, such as `1 week`. */
  readonly label: string;
}

/** The props of a field of a duration. */
interface DurationFieldProps<Unit extends string> {
  /** The name of the field, on its outline. */
  readonly label: string;
  /** The duration the field holds. */
  readonly value: DurationValue<Unit>;
  /** The units to pick from, each shown by its name. */
  readonly units: readonly Unit[];
  /** The error under the field. */
  readonly error?: string | undefined;
  /** Whether the field is required. */
  readonly required?: boolean;
  /** The durations a person picks in one step. */
  readonly quick?: readonly QuickDuration<Unit>[];
  /** Takes the duration typed or picked. */
  readonly onChange: (duration: DurationValue<Unit>) => void;
}

/**
 * Draws a field of a duration: its amount, typed, and its unit, picked, in one outline.
 *
 * The quick durations stand under the field and its error. A required field
 * marks its name with a red asterisk.
 */
export function DurationField<Unit extends string>({
  label,
  value,
  units,
  error,
  required = false,
  quick = [],
  onChange,
}: DurationFieldProps<Unit>): ReactElement {
  const id = useId();
  const { amount, unit } = value;
  const options = quick.map((choice) => ({
    label: choice.label,
    on: amount.trim() === choice.amount && unit === choice.unit,
    pick: () => {
      onChange({ amount: choice.amount, unit: choice.unit });
    },
  }));
  return (
    <div className={styles.withQuick}>
      <FieldFrame id={id} label={label} error={error} required={required}>
        <div className={Classes.join(styles.control, styles.duration)}>
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={1}
            required={required}
            value={amount}
            aria-invalid={error === undefined ? undefined : true}
            aria-describedby={error === undefined ? undefined : `${id}-error`}
            className={styles.amount}
            onChange={(event) => {
              onChange({ amount: event.target.value, unit });
            }}
          />
          <span className={styles.unitBox}>
            <select
              aria-label={`${label} unit`}
              value={unit}
              className={styles.unit}
              onChange={(event) => {
                const picked = units.find((name) => name === event.target.value);
                if (picked !== undefined) {
                  onChange({ amount, unit: picked });
                }
              }}
            >
              {units.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <span aria-hidden="true" className={styles.selectArrow}>
              <Icon name="chevronDown" size={18} />
            </span>
          </span>
        </div>
      </FieldFrame>
      <QuickPicks label="Quick lengths" options={options} />
    </div>
  );
}
