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

import type { ReactNode } from "react";

/** A column of a table of records, whose heading sorts the rows by it. */
export interface TableColumn<Row> {
  /** The ID of the column, unique in its table, that an order names it by. */
  readonly id: string;
  /** The heading of the column. */
  readonly header: string;
  /** The share of the table's width the column takes, such as `20%`. */
  readonly width: string;
  /** Draws the cell of the column in a row. */
  readonly cell: (row: Row) => ReactNode;
  /** Finds the value the column sorts the rows by. */
  readonly sortBy: (row: Row) => string | number;
  /** Draws a mark after the cell of a row, such as a picture of its state. */
  readonly mark?: ((row: Row) => ReactNode) | undefined;
  /** Draws a line under the cell of a row, or nothing for a row without one. */
  readonly subtitle?: ((row: Row) => ReactNode) | undefined;
}

/** The order of the rows of a table: the column they are sorted by, and its direction. */
export interface TableOrder {
  /** The ID of the column the rows are sorted by. */
  readonly column: string;
  /** Whether the rows go from the greatest value down. */
  readonly descending: boolean;
}

/** A row of a table as a phone shows it: its name, a line under it, and a mark at its end. */
export interface TablePhoneRow<Row> {
  /** Draws the words under the name of a row. */
  readonly line: (row: Row) => ReactNode;
  /** Draws the mark at the end of a row, such as its status. */
  readonly aside?: ((row: Row) => ReactNode) | undefined;
  /** Draws what stands under the words of a row, such as the share of its time that passed. */
  readonly below?: ((row: Row) => ReactNode) | undefined;
}
