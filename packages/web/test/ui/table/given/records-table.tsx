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

import { fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { RecordsTable } from "../../../../src/ui/table/records-table.js";
import type { TableColumn, TableOrder } from "../../../../src/ui/table/table-column.js";

/** A room the tables of the tests list. */
interface Room {
  readonly name: string;
  readonly seats: number;
}

const ROOMS: readonly Room[] = [
  { name: "Room 10", seats: 4 },
  { name: "room 9", seats: 12 },
  { name: "Attic", seats: 100 },
];

const COLUMNS: readonly TableColumn<Room>[] = [
  {
    id: "name",
    header: "Name",
    width: "60%",
    cell: (room) => room.name,
    sortBy: (room) => room.name,
  },
  {
    id: "seats",
    header: "Seats",
    width: "40%",
    cell: (room) => room.seats,
    sortBy: (room) => room.seats,
  },
];

/** Shows a table of rooms, by their names unless asked otherwise, and records the rooms picked. */
export function showRooms(defaultOrder: TableOrder = { column: "name", descending: false }) {
  const pick = vi.fn();
  render(
    <RecordsTable
      label="Rooms"
      rows={ROOMS}
      keyOf={(room) => room.name}
      columns={COLUMNS}
      phone={{ line: (room) => `${String(room.seats)} seats` }}
      defaultOrder={defaultOrder}
      picked="Attic"
      onPick={pick}
    />,
  );
  return pick;
}

/** Lists the names of the rooms in the order the table shows them. */
export function shownRooms() {
  return within(screen.getByRole("table", { name: "Rooms" }))
    .getAllByRole("rowheader")
    .map((header) => header.textContent);
}

/** Sorts the rooms by the heading of a column. */
export function sortBy(header: string) {
  fireEvent.click(screen.getByRole("button", { name: header }));
}

/** Reads the direction the heading of a column tells a screen reader. */
export function directionOf(header: string) {
  return screen.getByRole("columnheader", { name: header }).getAttribute("aria-sort");
}

/** Makes the screen as narrow as a phone's. */
export function narrowScreen() {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      Object.assign(new EventTarget(), {
        matches: query.includes("max-width"),
        media: query,
      }) as MediaQueryList,
  );
}
