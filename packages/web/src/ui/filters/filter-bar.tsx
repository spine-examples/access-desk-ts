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

import { useId, type ReactElement, type ReactNode } from "react";
import { Classes } from "../classes.js";
import { Icon } from "../icon/icon.js";
import styles from "./filters.module.css";

/** The props of the filters above a list. */
interface FilterBarProps {
  /** The number of the things that pass the filters. */
  readonly shown: number;
  /** The number of the things in the list, or nothing while the list is not read. */
  readonly total: number | undefined;
  /** The name of one thing of the list, such as `request`. */
  readonly thing: string;
  /** The filters. */
  readonly children: ReactNode;
}

/** Draws the filters above a list in a row, with the number of things that pass them at the end. */
export function FilterBar({ shown, total, thing, children }: FilterBarProps): ReactElement {
  return (
    <div className={styles.bar}>
      {children}
      <span role="status" className={styles.count}>
        {total === undefined ? null : countOf(shown, total, thing)}
      </span>
    </div>
  );
}

/** Counts the things that pass the filters in words, such as `8 requests`, or `3 of 8 requests` when some do not. */
function countOf(shown: number, total: number, thing: string): string {
  const all = `${String(total)} ${total === 1 ? thing : `${thing}s`}`;
  return shown === total ? all : `${String(shown)} of ${all}`;
}

/** The props of a field that searches a list. */
interface SearchFilterProps {
  /** The name of the field, shown in it while it is empty. */
  readonly label: string;
  /** The words typed into the field. */
  readonly value: string;
  /** Takes the words typed into the field. */
  readonly onChange: (value: string) => void;
}

/** Draws a field that keeps the things whose names hold the words typed into it. */
export function SearchFilter({ label, value, onChange }: SearchFilterProps): ReactElement {
  return (
    <label className={styles.search}>
      <Icon name="search" size={16} />
      <span className="visually-hidden">{label}</span>
      <input
        type="search"
        placeholder={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

/** The props of a filter that keeps the things of one kind. */
interface ChoiceFilterProps {
  /** The name of the filter for a screen reader. */
  readonly label: string;
  /** The name of the option that keeps the things of every kind. */
  readonly every: string;
  /** The kind the filter keeps, or an empty string for every kind. */
  readonly value: string;
  /** The kinds to pick from. */
  readonly options: readonly string[];
  /** Takes the kind picked, or an empty string for every kind. */
  readonly onChange: (value: string) => void;
}

/** Draws a filter that keeps the things of one kind, or of every kind, as a list to pick from. */
export function ChoiceFilter({
  label,
  every,
  value,
  options,
  onChange,
}: ChoiceFilterProps): ReactElement {
  const id = useId();
  return (
    <span className={styles.choice}>
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <select
        id={id}
        className={Classes.join(styles.select, value !== "" && styles.selectOn)}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <option value="">{every}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className={styles.arrow}>
        <Icon name="chevronDown" size={16} />
      </span>
    </span>
  );
}
