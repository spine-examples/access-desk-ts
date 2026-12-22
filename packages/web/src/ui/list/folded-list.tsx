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

import { useId, useState, type ReactElement } from "react";
import { Classes } from "../classes.js";
import { Icon } from "../icon/icon.js";
import { List } from "./list.js";
import styles from "./list.module.css";

/** The props of a list that shows its first things and folds the rest. */
interface FoldedListProps {
  /** The things the list always shows. */
  readonly first: readonly ReactElement[];
  /** The things the list shows once unfolded. */
  readonly rest: readonly ReactElement[];
}

/**
 * Draws a list that shows its first things, and unfolds the rest under them when the person asks.
 *
 * The rest slides open and shut right under the first things, and the line
 * that unfolds it right under the rest, with no gap between them. While
 * shut, the rest is out of reach of the keyboard and of a screen reader.
 */
export function FoldedList({ first, rest }: FoldedListProps): ReactElement {
  const [unfolded, setUnfolded] = useState(false);
  const id = useId();
  return (
    <div>
      <List plain>{first}</List>
      {rest.length === 0 ? null : (
        <>
          <div
            id={id}
            inert={!unfolded}
            className={Classes.join(styles.rest, unfolded && styles.restOpen)}
          >
            <div className={styles.restInner}>
              <List plain>{rest}</List>
            </div>
          </div>
          <FoldToggle
            controls={id}
            hidden={rest.length}
            unfolded={unfolded}
            onToggle={() => {
              setUnfolded((current) => !current);
            }}
          />
        </>
      )}
    </div>
  );
}

/** The props of the line that unfolds the rest of a list. */
interface FoldToggleProps {
  /** The ID of the part of the list the line unfolds. */
  readonly controls: string;
  /** The number of the things the folded part holds. */
  readonly hidden: number;
  /** Whether the rest of the list is unfolded. */
  readonly unfolded: boolean;
  /** Unfolds the rest of the list, or folds it again. */
  readonly onToggle: () => void;
}

/**
 * Draws the line at the end of a list that unfolds the rest of it, and folds it again.
 *
 * It reads as a quiet line of the list, not as a button beside it.
 */
function FoldToggle({ controls, hidden, unfolded, onToggle }: FoldToggleProps): ReactElement {
  return (
    <button
      type="button"
      aria-expanded={unfolded}
      aria-controls={controls}
      className={styles.more}
      onClick={onToggle}
    >
      {unfolded ? "Show less" : `Show ${String(hidden)} more`}
      <Icon name={unfolded ? "chevronUp" : "chevronDown"} size={14} />
    </button>
  );
}
