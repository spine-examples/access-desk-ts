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

import type { ReactElement } from "react";
import { Classes } from "../classes.js";
import styles from "./form.module.css";

/** A value a person picks in one step instead of typing it. */
interface QuickOption {
  /** The name of the value. */
  readonly label: string;
  /** Whether the field holds this value. */
  readonly on: boolean;
  /** Puts the value into the field. */
  readonly pick: () => void;
}

/** The props of the values of a field a person picks in one step. */
interface QuickPicksProps {
  /** The name of the values for a screen reader. */
  readonly label: string;
  /** The values. */
  readonly options: readonly QuickOption[];
}

/** Draws the values of a field a person picks in one step, the one the field holds marked. */
export function QuickPicks({ label, options }: QuickPicksProps): ReactElement | null {
  return options.length === 0 ? null : (
    <div role="group" aria-label={label} className={styles.quick}>
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={option.on}
          className={Classes.join(styles.chip, option.on && styles.chipOn)}
          onClick={option.pick}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
