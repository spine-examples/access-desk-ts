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

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LATEST, focusedDay, openCalendar, press, turn } from "./given/date-time.js";

describe("CalendarGrid should", () => {
  it("move the focus between days and months by the keys", () => {
    openCalendar();
    expect(focusedDay()).toBe("2026-12-22");

    press("ArrowRight", "ArrowDown");
    expect(focusedDay()).toBe("2026-12-30");

    press("PageDown", "ArrowUp", "ArrowLeft");
    expect(focusedDay()).toBe("2027-01-22");
  });

  it("stop the focus at the earliest day that may be picked, and go on from it", () => {
    openCalendar();

    press("ArrowLeft", "ArrowUp");
    expect(focusedDay()).toBe("2026-12-22");

    press("PageDown", "ArrowUp", "ArrowUp", "PageUp");
    expect(focusedDay()).toBe("2026-12-22");

    press("ArrowRight");
    expect(focusedDay()).toBe("2026-12-23");
  });

  it("stop the focus at the latest day that may be picked", () => {
    openCalendar(LATEST);

    press("ArrowRight", "PageDown");

    expect(focusedDay()).toBe("2027-02-05");
  });

  it("offer only the days between the earliest and the latest", () => {
    openCalendar();

    expect(screen.getByLabelText("Monday, 21 December 2026")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("Tuesday, 22 December 2026")).toHaveProperty("disabled", false);
  });

  it("keep the focus on the button of a month until no month is left", () => {
    openCalendar();

    const after = turn("The month after");
    expect(document.activeElement).toBe(after);

    turn("The month after");
    expect(after.disabled).toBe(true);
    expect(focusedDay()).toBe("2027-02-05");
  });
});
