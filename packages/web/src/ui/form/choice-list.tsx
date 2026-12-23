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
import { FieldError } from "./field-frame.js";
import { RequiredMark } from "./required-mark.js";
import styles from "./form.module.css";

/** One of the options a person picks from. */
interface ChoiceOption<Value extends string> {
  /** The value the option stands for. */
  readonly value: Value;
  /** The name of the option. */
  readonly label: string;
  /** A line about the option under its name. */
  readonly note?: string | undefined;
}

/** The props of options to pick one from as the lines of a list. */
interface ChoiceListProps<Value extends string> {
  /** The name of the options. */
  readonly legend: string;
  /** Whether a pick is required. */
  readonly required?: boolean;
  /** The options. */
  readonly options: readonly ChoiceOption<Value>[];
  /** The value picked, or nothing before the pick. */
  readonly value: Value | undefined;
  /** The error under the options. */
  readonly error?: string | undefined;
  /** Takes the value picked. */
  readonly onChange: (value: Value) => void;
}

/**
 * Draws options to pick one from as the lines of a list, each with its name and a line about it.
 *
 * The error of the pick stands under the list.
 */
export function ChoiceList<Value extends string>({
  legend,
  required = false,
  options,
  value,
  error,
  onChange,
}: ChoiceListProps<Value>): ReactElement {
  const name = useId();
  return (
    <fieldset
      aria-describedby={error === undefined ? undefined : `${name}-error`}
      className={Classes.join(styles.group, styles.choices)}
    >
      <legend className={styles.legend}>
        {legend}
        {required ? <RequiredMark spoken /> : null}
      </legend>
      {options.map((option) => (
        <label key={option.value} className={styles.choice}>
          <span
            className={Classes.join(
              styles.choiceRow,
              option.value === value && styles.choiceChecked,
            )}
          >
            <input
              type="radio"
              required={required}
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => {
                onChange(option.value);
              }}
            />
            <span>
              <span className={styles.choiceLabel}>{option.label}</span>
              {option.note === undefined ? null : (
                <span className={styles.choiceNote}>{option.note}</span>
              )}
            </span>
          </span>
        </label>
      ))}
      {error === undefined ? null : <FieldError id={`${name}-error`}>{error}</FieldError>}
    </fieldset>
  );
}

/** The props of a few options side by side in one outline. */
interface SegmentedButtonsProps<Value extends string> {
  /** The name of the options for a screen reader. */
  readonly label: string;
  /** The options. */
  readonly options: readonly ChoiceOption<Value>[];
  /** The value of the option that is on. */
  readonly value: Value;
  /** Takes the value of the option turned on. */
  readonly onChange: (value: Value) => void;
}

/** Draws a few options side by side in one outline, one of them on. */
export function SegmentedButtons<Value extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedButtonsProps<Value>): ReactElement {
  return (
    <div role="group" aria-label={label} className={styles.segments}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          className={Classes.join(styles.segment, option.value === value && styles.segmentOn)}
          onClick={() => {
            onChange(option.value);
          }}
        >
          {option.value === value ? <Icon name="check" size={16} /> : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}
