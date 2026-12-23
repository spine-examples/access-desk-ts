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

import { useId, type ReactElement } from "react";
import { Icon } from "../icon/icon.js";
import type { TableColumn, TableOrder } from "./table-column.js";
import styles from "./table.module.css";

/** The props of the choice of the order of a list. */
interface SortChoiceProps {
  /** The columns the list may be sorted by. */
  readonly columns: readonly Pick<TableColumn<never>, "id" | "header">[];
  /** The order of the list. */
  readonly order: TableOrder;
  /** Sorts the list in another order. */
  readonly onSort: (order: TableOrder) => void;
}

/**
 * Draws the choice of the column a list is sorted by, and the button that turns its direction.
 *
 * Picking another column sorts the list by it, ascending.
 */
export function SortChoice({ columns, order, onSort }: SortChoiceProps): ReactElement {
  const id = useId();
  return (
    <div className={styles.sortChoice}>
      <label htmlFor={id}>Sort by</label>
      <select
        id={id}
        className={styles.sortSelect}
        value={order.column}
        onChange={(event) => {
          onSort({ column: event.target.value, descending: false });
        }}
      >
        {columns.map((column) => (
          <option key={column.id} value={column.id}>
            {column.header}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={styles.sortDirection}
        aria-label={order.descending ? "Descending" : "Ascending"}
        onClick={() => {
          onSort({ column: order.column, descending: !order.descending });
        }}
      >
        <Icon name={order.descending ? "arrowDown" : "arrowUp"} size={16} />
      </button>
    </div>
  );
}
