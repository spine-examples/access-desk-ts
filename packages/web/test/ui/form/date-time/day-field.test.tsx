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
import { describe, expect, it } from "vitest";
import { LATEST, NOW, dayButton, heldMoment, openCalendar } from "./given/date-time.js";

describe("DayField should", () => {
  it("pick a day with the time kept, and return the focus to the field", () => {
    openCalendar();

    fireEvent.click(screen.getByLabelText("Wednesday, 30 December 2026"));

    expect(heldMoment()).toEqual(new Date(2026, 11, 30, 13, 30));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(dayButton());
  });

  it("keep the moment within the limits when the time of the day picked is outside them", () => {
    openCalendar(LATEST);

    fireEvent.click(screen.getByLabelText("The month before"));
    fireEvent.click(screen.getByLabelText("The month before"));
    fireEvent.click(screen.getByLabelText("Tuesday, 22 December 2026"));

    expect(heldMoment()).toEqual(NOW);
  });

  it("close the calendar on Escape, and keep the day", () => {
    openCalendar();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(heldMoment()).toEqual(NOW);
    expect(document.activeElement).toBe(dayButton());
  });

  it("close the calendar on a press beside it", () => {
    openCalendar();

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
