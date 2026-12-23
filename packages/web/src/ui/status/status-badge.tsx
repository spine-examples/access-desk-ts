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
import { Classes } from "../classes.js";
import { Icon, type IconName } from "../icon/icon.js";
import type { Tone } from "./tone.js";
import { WithHint } from "./with-hint.js";
import styles from "./status.module.css";

/** The mark of each tone, on a 10 by 10 grid. */
const MARKS: Readonly<Record<Tone, ReactElement | null>> = {
  waiting: <circle cx="5" cy="5" r="3.5" strokeWidth="2" />,
  warning: null,
  done: <path d="M1.5 5.2 4 7.6 8.5 2.6" strokeWidth="1.8" />,
  progress: <circle cx="5" cy="5" r="3.5" strokeWidth="1.5" strokeDasharray="2 1.6" />,
  danger: <path d="M2 2l6 6M8 2l-6 6" strokeWidth="1.8" />,
  neutral: <path d="M2 5h6" strokeWidth="1.8" />,
};

/** The props of a short state in color. */
interface StatusBadgeProps {
  /** The kind of state. */
  readonly tone: Tone;
  /** The picture before the words, in place of the mark of the tone. */
  readonly mark?: IconName | undefined;
  /** The tone of the dot in the corner, for something more that waits on the state. */
  readonly dot?: Tone | undefined;
  /** The hint on the badge. */
  readonly hint?: string | undefined;
  /** The words of the state. */
  readonly children: ReactNode;
}

/**
 * Draws a short state in color, with a mark and a word so color is never alone.
 *
 * The mark follows the tone, unless a picture is given for it. A dot in the
 * corner, in a tone of its own, says that something more waits on the
 * state. A badge with a hint shows it while the pointer rests on the badge
 * or the badge has the keyboard focus.
 */
export function StatusBadge({ tone, mark, dot, hint, children }: StatusBadgeProps): ReactElement {
  return (
    <WithHint hint={hint} className={Classes.join(styles.badge, styles[tone])}>
      {mark === undefined ? (
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
        >
          {MARKS[tone]}
        </svg>
      ) : (
        <Icon name={mark} size={12} />
      )}
      {children}
      {dot === undefined ? null : (
        <span aria-hidden="true" className={Classes.join(styles.dot, styles[dot])} />
      )}
    </WithHint>
  );
}

/** The props of badges in a row. */
interface StatusBadgesProps {
  /** The badges. */
  readonly children: ReactNode;
}

/** Draws badges in a row that wraps onto the next line when they do not fit. */
export function StatusBadges({ children }: StatusBadgesProps): ReactElement {
  return <span className={styles.badges}>{children}</span>;
}

/** The props of a class something belongs to. */
interface StatusTagProps {
  /** The color of the class. */
  readonly tone: Tone;
  /** The hint on what the class means. */
  readonly hint?: string | undefined;
  /** The name of the class. */
  readonly children: ReactNode;
}

/**
 * Draws a class something belongs to in color, with a hint on what the class means.
 *
 * The hint shows while the pointer rests on the tag or the tag has the
 * keyboard focus, and a screen reader reads it with the tag.
 */
export function StatusTag({ tone, hint, children }: StatusTagProps): ReactElement {
  return (
    <WithHint hint={hint} className={Classes.join(styles.badge, styles[tone])}>
      {children}
    </WithHint>
  );
}

/** The props of a picture that stands for a state. */
interface StatusSignProps {
  /** The picture. */
  readonly mark: IconName;
  /** The words a screen reader reads for the picture. */
  readonly label: string;
  /** The hint on the picture. */
  readonly hint: string;
}

/**
 * Draws a picture that stands for a state, with a hint on it.
 *
 * The hint shows while the pointer rests on the picture or it has the
 * keyboard focus. A screen reader reads the label, then the hint.
 */
export function StatusSign({ mark, label, hint }: StatusSignProps): ReactElement {
  return (
    <WithHint hint={hint} label={label} className={styles.sign}>
      <Icon name={mark} size={14} />
    </WithHint>
  );
}

/** The props of a few words in the color of a tone. */
interface StatusWordsProps {
  /** The tone the words take the color of. */
  readonly tone: Tone;
  /** The words. */
  readonly children: ReactNode;
}

/** Draws a few words in the color of a tone, among the words around them. */
export function StatusWords({ tone, children }: StatusWordsProps): ReactElement {
  return <span className={Classes.join(styles.words, styles[tone])}>{children}</span>;
}
