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
import styles from "./status.module.css";

/** The props of a line in place of missing content. */
interface StatusLineProps {
  /** The words of the line. */
  readonly children: ReactNode;
}

/** Draws a line in place of content that is still awaited or that is empty. */
export function StatusLine({ children }: StatusLineProps): ReactElement {
  return <p className={styles.statusLine}>{children}</p>;
}
