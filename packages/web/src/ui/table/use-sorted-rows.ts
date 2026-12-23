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

import { useCallback, useLayoutEffect, useRef, useState, type RefCallback } from "react";
import type { TableColumn, TableOrder } from "./table-column.js";

/** The time a row takes to move to its place once the order changes, in milliseconds. */
const MOVING_MS = 260;

/** The rows of a table in the order the person picked, and the way to change it. */
export interface SortedRows<Row> {
  /** The order of the rows. */
  readonly order: TableOrder;
  /** The rows in their order. */
  readonly rows: readonly Row[];
  /** Sorts the rows in another order, moving each to its new place smoothly. */
  readonly sort: (order: TableOrder) => void;
  /** Holds the element whose children are the rows, each carrying the key of its record. */
  readonly body: RefCallback<HTMLElement>;
}

/**
 * Sorts the rows of a table by the column the person picks, ascending or descending.
 *
 * Numbers sort by size and words as a person reads them. Once the order
 * changes, each row moves from its old place to its new one, unless the
 * person asks for reduced motion.
 *
 * @param rows the rows as given
 * @param columns the columns of the table
 * @param defaultOrder the order the rows start in
 * @returns the rows in their order, and the way to change it
 */
export function useSortedRows<Row>(
  rows: readonly Row[],
  columns: readonly TableColumn<Row>[],
  defaultOrder: TableOrder,
): SortedRows<Row> {
  const [order, setOrder] = useState(defaultOrder);
  const body = useRef<HTMLElement | null>(null);
  const before = useRef<ReadonlyMap<string, number>>(undefined);
  const hold = useCallback((element: HTMLElement | null) => {
    body.current = element;
  }, []);
  useLayoutEffect(() => {
    const places = before.current;
    before.current = undefined;
    if (places === undefined || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    for (const row of rowsOf(body.current)) {
      const from = places.get(row.dataset.key ?? "");
      const by = from === undefined ? 0 : from - row.getBoundingClientRect().top;
      if (by !== 0) {
        row.animate([{ transform: `translateY(${String(by)}px)` }, { transform: "none" }], {
          duration: MOVING_MS,
          easing: "ease",
        });
      }
    }
  }, [order]);
  const sort = (next: TableOrder) => {
    before.current = new Map(
      rowsOf(body.current).map((row) => [row.dataset.key ?? "", row.getBoundingClientRect().top]),
    );
    setOrder(next);
  };
  const sorter = columns.find((column) => column.id === order.column)?.sortBy;
  const sorted =
    sorter === undefined
      ? rows
      : rows.toSorted((left, right) => {
          const compared = compare(sorter(left), sorter(right));
          return order.descending ? -compared : compared;
        });
  return { order, rows: sorted, sort, body: hold };
}

/** Lists the rows of a table body or of a list, each of which carries the key of its record. */
function rowsOf(body: HTMLElement | null): readonly HTMLElement[] {
  return body === null
    ? []
    : [...body.children].filter((row): row is HTMLElement => row instanceof HTMLElement);
}

/** Compares two values a column sorts by: numbers by size, words as a person reads them. */
function compare(left: string | number, right: string | number): number {
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  return String(left).localeCompare(String(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}
