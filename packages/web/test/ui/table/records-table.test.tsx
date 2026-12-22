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

import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { directionOf, narrowScreen, showRooms, shownRooms, sortBy } from "./given/records-table.js";

describe("RecordsTable should", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sort words as a person reads them", () => {
    showRooms({ column: "name", descending: false });

    expect(shownRooms()).toEqual(["Attic", "room 9", "Room 10"]);
    expect(directionOf("Name")).toBe("ascending");
    expect(directionOf("Seats")).toBe("none");
  });

  it("start in the order the page asks for", () => {
    showRooms({ column: "seats", descending: true });

    expect(shownRooms()).toEqual(["Attic", "room 9", "Room 10"]);
    expect(directionOf("Seats")).toBe("descending");
  });

  it("sort by a heading, ascending first and descending on the next click", () => {
    showRooms();

    sortBy("Seats");
    expect(shownRooms()).toEqual(["Room 10", "room 9", "Attic"]);

    sortBy("Seats");
    expect(shownRooms()).toEqual(["Attic", "room 9", "Room 10"]);
    expect(directionOf("Seats")).toBe("descending");
    expect(directionOf("Name")).toBe("none");
  });

  it("pick a row once by its name or by a click anywhere on it", () => {
    const pick = showRooms();

    fireEvent.click(screen.getByRole("button", { name: "Room 10" }));
    fireEvent.click(screen.getByRole("cell", { name: "12" }));

    expect(pick.mock.calls).toEqual([["Room 10"], ["room 9"]]);
    expect(screen.getByRole("button", { name: "Attic" }).getAttribute("aria-current")).toBe("true");
  });

  it("list the rows on a phone, sorted by a choice above them", () => {
    narrowScreen();
    const pick = showRooms();
    const names = () =>
      screen.getAllByRole("button", { name: /room|attic/iu }).map((name) => name.textContent);
    expect(screen.queryByRole("table")).toBeNull();
    expect(names()).toEqual(["Attic", "room 9", "Room 10"]);

    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "seats" } });
    expect(names()).toEqual(["Room 10", "room 9", "Attic"]);

    fireEvent.click(screen.getByRole("button", { name: "Ascending" }));
    expect(names()).toEqual(["Attic", "room 9", "Room 10"]);

    fireEvent.click(screen.getByText("12 seats"));
    expect(pick.mock.calls).toEqual([["room 9"]]);
  });
});
