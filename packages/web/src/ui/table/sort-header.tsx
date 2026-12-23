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
import { Icon, type IconName } from "../icon/icon.js";
import type { TableColumn, TableOrder } from "./table-column.js";
import styles from "./table.module.css";

/** The arrow of each direction of the rows. */
const ARROWS = {
  ascending: "arrowUp",
  descending: "arrowDown",
  none: "arrowUpDown",
} as const satisfies Readonly<Record<string, IconName>>;

/** The props of the heading of a column. */
interface SortHeaderProps {
  /** The column. */
  readonly column: Pick<TableColumn<never>, "id" | "header" | "width">;
  /** The order of the rows. */
  readonly order: TableOrder;
  /** Sorts the rows in another order. */
  readonly onSort: (order: TableOrder) => void;
}

/**
 * Draws the heading of a column, a button that sorts the rows by it, ascending first and descending on the next click.
 *
 * An arrow beside the heading shows the order of the rows sorted by the
 * column; the other headings show theirs while the pointer rests on them.
 */
export function SortHeader({ column, order, onSort }: SortHeaderProps): ReactElement {
  const direction =
    order.column !== column.id ? "none" : order.descending ? "descending" : "ascending";
  return (
    <th scope="col" style={{ width: column.width }} aria-sort={direction}>
      <button
        type="button"
        className={styles.sort}
        onClick={() => {
          onSort({ column: column.id, descending: direction === "ascending" });
        }}
      >
        <span className={styles.sortName}>{column.header}</span>
        <span className={Classes.join(styles.arrow, direction === "none" && styles.arrowIdle)}>
          <Icon name={ARROWS[direction]} size={14} />
        </span>
      </button>
    </th>
  );
}
