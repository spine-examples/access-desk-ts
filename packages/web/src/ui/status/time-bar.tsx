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
import type { Tone } from "./tone.js";
import styles from "./status.module.css";

/** The time requested beyond the end of a period, as a share of the period. */
interface AddedTime {
  /** The share of the period the requested time takes. */
  readonly share: number;
  /** The tone of the request. */
  readonly tone: Tone;
}

/** The props of the share of a period that has passed. */
interface TimeBarProps {
  /** The share of the period that has passed, from 0 to 1. */
  readonly used: number;
  /** The words a screen reader reads for the bar. */
  readonly label: string;
  /** The time requested beyond the end of the period. */
  readonly added?: AddedTime | undefined;
}

/**
 * Draws the share of a period that has passed as a bar.
 *
 * Time requested beyond the end of the period is hatched at the end of the
 * bar, in the tone of the request.
 */
export function TimeBar({ used, label, added }: TimeBarProps): ReactElement {
  return (
    <span role="img" aria-label={label} className={styles.timeBar}>
      <span className={styles.timeUsed} style={{ width: `${String(Math.round(used * 100))}%` }} />
      {added === undefined ? null : (
        <span
          className={Classes.join(styles.timeAdded, styles[added.tone])}
          style={{ width: `${String(Math.round(added.share * 100))}%` }}
        />
      )}
    </span>
  );
}
