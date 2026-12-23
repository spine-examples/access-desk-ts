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
import styles from "./filters.module.css";

/** The props of a text with the words of a search marked in it. */
interface MarkedTextProps {
  /** The text. */
  readonly text: string;
  /** The words typed into the search. */
  readonly words: string;
}

/**
 * Draws a text with each place that holds the words typed into a search marked.
 *
 * The words are found as `TextSearch.holds` finds them. A text with no such
 * place, or empty words, shows as it is.
 */
export function MarkedText({ text, words }: MarkedTextProps): ReactElement {
  const lower = text.toLocaleLowerCase();
  const sought = words.trim().toLocaleLowerCase();
  if (sought === "" || lower.length !== text.length) {
    return <>{text}</>;
  }
  const parts: ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(sought);
  while (at >= 0) {
    parts.push(
      text.slice(from, at),
      <mark key={at} className={styles.mark}>
        {text.slice(at, at + sought.length)}
      </mark>,
    );
    from = at + sought.length;
    at = lower.indexOf(sought, from);
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}
