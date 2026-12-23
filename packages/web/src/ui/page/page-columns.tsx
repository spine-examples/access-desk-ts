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
import styles from "./page.module.css";

/** The props of the parts of a page laid out together. */
interface PageColumnsProps {
  /** The parts. */
  readonly children: ReactNode;
}

/** Lays parts of a page out side by side on a wide screen, one under another on a phone. */
export function PageColumns({ children }: PageColumnsProps): ReactElement {
  return <div className={styles.columns}>{children}</div>;
}

/** The props of the parts of a page in one column. */
interface PageColumnProps {
  /** The parts. */
  readonly children: ReactNode;
}

/** Lays parts of a page out one under another, as one column. */
export function PageColumn({ children }: PageColumnProps): ReactElement {
  return <div className={styles.column}>{children}</div>;
}
