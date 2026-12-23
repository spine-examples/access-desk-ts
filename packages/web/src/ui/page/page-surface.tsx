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

/** The props of the surface that holds a page. */
interface PageSurfaceProps {
  /** The page itself. */
  readonly children: ReactNode;
}

/**
 * Draws the white surface that holds the page itself.
 *
 * On a phone the surface is the whole screen under the top bar, with no
 * card around it.
 */
export function PageSurface({ children }: PageSurfaceProps): ReactElement {
  return <main className={styles.surface}>{children}</main>;
}
