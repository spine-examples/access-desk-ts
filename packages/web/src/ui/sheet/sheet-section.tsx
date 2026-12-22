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
import { Icon } from "../icon/icon.js";
import styles from "./sheet.module.css";

/** The props of a part of a side panel. */
interface SheetSectionProps {
  /** The heading of the part. */
  readonly title: string;
  /** The content of the part. */
  readonly children: ReactNode;
}

/** Draws a part of a side panel under its own heading. */
export function SheetSection({ title, children }: SheetSectionProps): ReactElement {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className={styles.section}>
      <h3 id={heading} className={styles.sectionTitle}>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** The props of what a side panel is about. */
interface SheetIntroProps {
  /** The name of the thing the panel is about. */
  readonly title: string;
  /** The line about the thing under its name. */
  readonly text?: string | undefined;
}

/** Draws what a side panel is about at the top of its content: its name, and a line about it under the name. */
export function SheetIntro({ title, text }: SheetIntroProps): ReactElement {
  return (
    <div className={styles.intro}>
      <h3 className={styles.introTitle}>{title}</h3>
      {text === undefined || text === "" ? null : <p className={styles.introText}>{text}</p>}
    </div>
  );
}

/** The props of an action that ended well. */
interface SheetDoneProps {
  /** The heading of the outcome. */
  readonly title: string;
  /** The words under the heading. */
  readonly children: ReactNode;
}

/** Draws an action that ended well at the top of a side panel's content: a check mark, a heading, and a line under it. */
export function SheetDone({ title, children }: SheetDoneProps): ReactElement {
  return (
    <div role="status" className={styles.done}>
      <span aria-hidden="true" className={styles.doneMark}>
        <Icon name="check" size={28} />
      </span>
      <h3 className={styles.doneTitle}>{title}</h3>
      <div className={styles.doneText}>{children}</div>
    </div>
  );
}
