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

import type { MouseEvent, ReactElement, ReactNode } from "react";
import { Classes } from "../classes.js";
import { SortChoice } from "./sort-choice.js";
import { SortHeader } from "./sort-header.js";
import type { TableColumn, TableOrder, TablePhoneRow } from "./table-column.js";
import { useMediaQuery } from "./use-media-query.js";
import { useSortedRows, type SortedRows } from "./use-sorted-rows.js";
import styles from "./table.module.css";

/** The widths of the screen that the pages lay out for a phone. */
const PHONE = "(max-width: 767px)";

/** The props of the table of records a page lists. */
interface RecordsTableProps<Row> {
  /** The name of the table for a screen reader. */
  readonly label: string;
  /** The records, one a row. */
  readonly rows: readonly Row[];
  /** Finds the key of the record of a row. */
  readonly keyOf: (row: Row) => string;
  /** The columns of the table, the first of them naming the rows. */
  readonly columns: readonly TableColumn<Row>[];
  /** The order the rows start in. */
  readonly defaultOrder: TableOrder;
  /** The row as a phone shows it. */
  readonly phone: TablePhoneRow<Row>;
  /** The key of the picked record, or an empty string while none is picked. */
  readonly picked: string;
  /** Picks the record of a row. */
  readonly onPick: (key: string) => void;
}

/**
 * Draws the table of records a page lists, one of which the person may pick.
 *
 * The first column names the rows, and its cell heads each row. A row is
 * picked by a click anywhere on it, and by its name, a button, from the
 * keyboard. The picked row stands out. A mark after the name of a row, such
 * as a picture of its state, stands outside the button.
 *
 * A click on the heading of a column sorts the rows by it, ascending first
 * and descending on the next click, one column at a time. An arrow beside
 * the heading shows the order; the other headings show theirs while the
 * pointer rests on them. The rows move to their new places smoothly.
 *
 * A phone shows the rows as a list instead: the name of each row, the line
 * the page draws under it, and the mark at its end. A choice of the column
 * and a button of the direction above the list sort it.
 */
export function RecordsTable<Row>({
  rows,
  defaultOrder,
  phone,
  onPick,
  ...rest
}: RecordsTableProps<Row>): ReactElement {
  const narrow = useMediaQuery(PHONE);
  const sorted = useSortedRows(rows, rest.columns, defaultOrder);
  const pick = (event: MouseEvent) => {
    const row = (event.target as Element).closest<HTMLElement>("[data-key]");
    if (row?.dataset.key !== undefined) {
      onPick(row.dataset.key);
    }
  };
  return narrow ? (
    <PhoneRows {...rest} sorted={sorted} phone={phone} onClick={pick} />
  ) : (
    <WideRows {...rest} sorted={sorted} onClick={pick} />
  );
}

/** The props of the rows of a table, in the order the person picked. */
interface RowsProps<Row> extends Pick<
  RecordsTableProps<Row>,
  "label" | "keyOf" | "columns" | "picked"
> {
  /** The rows in their order, and the way to change it. */
  readonly sorted: SortedRows<Row>;
  /** Picks the record of the row clicked. */
  readonly onClick: (event: MouseEvent) => void;
}

/** Draws the rows as a table whose headings sort them. */
function WideRows<Row>({
  label,
  keyOf,
  columns,
  picked,
  sorted: { order, rows, sort, body },
  onClick,
}: RowsProps<Row>): ReactElement {
  return (
    <div className={styles.scroll}>
      <table aria-label={label} className={styles.table}>
        <thead>
          <tr>
            {columns.map((column) => (
              <SortHeader key={column.id} column={column} order={order} onSort={sort} />
            ))}
          </tr>
        </thead>
        <tbody ref={body} onClick={onClick}>
          {rows.map((row) => {
            const key = keyOf(row);
            return (
              <tr
                key={key}
                data-key={key}
                className={Classes.join(key === picked && styles.picked)}
              >
                {columns.map((column, place) => {
                  const subtitle = column.subtitle?.(row);
                  const under = (
                    <>
                      {column.mark?.(row)}
                      {subtitle === undefined ? null : (
                        <span className={styles.rowSubtitle}>{subtitle}</span>
                      )}
                    </>
                  );
                  return place === 0 ? (
                    <th key={column.id} scope="row">
                      <RowName picked={key === picked}>{column.cell(row)}</RowName>
                      {under}
                    </th>
                  ) : (
                    <td key={column.id}>
                      {column.cell(row)}
                      {under}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The props of the rows of a table on a phone. */
interface PhoneRowsProps<Row> extends RowsProps<Row> {
  /** The row as a phone shows it. */
  readonly phone: TablePhoneRow<Row>;
}

/** Draws the rows as a list, with the choice of its order above it. */
function PhoneRows<Row>({
  label,
  keyOf,
  columns,
  picked,
  sorted: { order, rows, sort, body },
  phone,
  onClick,
}: PhoneRowsProps<Row>): ReactElement {
  const [naming] = columns;
  return (
    <div>
      <SortChoice columns={columns} order={order} onSort={sort} />
      <ul ref={body} aria-label={label} className={styles.items} onClick={onClick}>
        {rows.map((row) => {
          const key = keyOf(row);
          const subtitle = naming?.subtitle?.(row);
          const aside = phone.aside?.(row);
          const below = phone.below?.(row);
          return (
            <li
              key={key}
              data-key={key}
              className={Classes.join(styles.item, key === picked && styles.pickedItem)}
            >
              <div className={styles.itemMain}>
                <span className={styles.itemName}>
                  <RowName picked={key === picked}>{naming?.cell(row)}</RowName>
                  {naming?.mark?.(row)}
                </span>
                {subtitle === undefined ? null : (
                  <span className={styles.rowSubtitle}>{subtitle}</span>
                )}
                <span className={styles.itemLine}>{phone.line(row)}</span>
              </div>
              {aside === undefined ? null : <div className={styles.itemAside}>{aside}</div>}
              {below === undefined ? null : <div className={styles.itemBelow}>{below}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The props of the name of a row. */
interface RowNameProps {
  /** Whether the row is the picked one. */
  readonly picked: boolean;
  /** The name of the row. */
  readonly children: ReactNode;
}

/** Draws the name of a row, a button so the keyboard picks the row too. */
function RowName({ picked, children }: RowNameProps): ReactElement {
  return (
    <button type="button" className={styles.rowTitle} aria-current={picked ? "true" : undefined}>
      {children}
    </button>
  );
}
