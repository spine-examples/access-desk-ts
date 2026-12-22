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

import type { ReactElement, ReactNode } from "react";
import styles from "./detail-list.module.css";

/** A detail of something: its name and its value. */
interface Detail {
  /** The name of the detail. */
  readonly name: string;
  /** The value of the detail, or nothing to leave the detail out. */
  readonly value: ReactNode;
}

/** The props of the details of one thing. */
interface DetailListProps {
  /** The details, in the order they are drawn. */
  readonly details: readonly Detail[];
}

/**
 * Draws the details of one thing as the rows of a table, each name with its value beside it.
 *
 * A detail with no value is left out.
 */
export function DetailList({ details }: DetailListProps): ReactElement {
  return (
    <dl className={styles.details}>
      {details.map(({ name, value }) =>
        value === undefined ? null : (
          <div key={name} className={styles.detail}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ),
      )}
    </dl>
  );
}
