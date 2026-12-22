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
import styles from "./page.module.css";

/** The number of the things a part of a page counts. */
interface SectionCount {
  /** The number itself. */
  readonly value: number;
  /** The words a screen reader reads for the number. */
  readonly spoken: string;
}

/** The props of a part of a page. */
interface PageSectionProps {
  /** The heading of the part. */
  readonly title: string;
  /** The number of the things the part counts. */
  readonly count?: SectionCount | undefined;
  /** The action at the end of the heading's line. */
  readonly action?: ReactNode;
  /** The content of the part. */
  readonly children: ReactNode;
}

/**
 * Draws a part of a page under its own heading.
 *
 * The number of the things the part counts stands beside the heading, and a
 * screen reader reads the words given for it. An action, such as a link to
 * the whole list, stands at the end of the heading's line.
 */
export function PageSection({ title, count, action, children }: PageSectionProps): ReactElement {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 id={heading} className={styles.sectionTitle}>
          {title}
        </h2>
        {count === undefined ? null : (
          <span className={styles.sectionCount}>
            <span aria-hidden="true">{count.value}</span>
            <span className="visually-hidden">{count.spoken}</span>
          </span>
        )}
        {action === undefined ? null : <span className={styles.sectionAction}>{action}</span>}
      </div>
      {children}
    </section>
  );
}
