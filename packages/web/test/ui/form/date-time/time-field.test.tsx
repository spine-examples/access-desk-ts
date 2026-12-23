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

import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NOW, empty, heldMoment, insert, part, press, showTime, type } from "./given/date-time.js";

describe("TimeField should", () => {
  it("take the hours and then the minutes, digit by digit", () => {
    showTime();
    act(() => {
      part("hours").focus();
    });

    type("18");
    expect(document.activeElement).toBe(part("minutes"));

    type("05");
    expect(heldMoment()).toEqual(new Date(2026, 11, 22, 18, 5));
  });

  it("move on to the minutes after a digit no hour of two digits starts with", () => {
    showTime();
    act(() => {
      part("hours").focus();
    });

    type("7");

    expect(part("hours").value).toBe("07");
    expect(document.activeElement).toBe(part("minutes"));
  });

  it("fill the whole time from a paste", () => {
    showTime();
    act(() => {
      part("hours").focus();
    });

    insert("16:45");

    expect(heldMoment()).toEqual(new Date(2026, 11, 22, 16, 45));
  });

  it("go on with the minutes begun by the last digit of a paste", () => {
    showTime();
    act(() => {
      part("hours").focus();
    });

    insert("184");
    type("5");

    expect(heldMoment()).toEqual(new Date(2026, 11, 22, 18, 45));
  });

  it.each(["Enter", "Escape"])(
    "show the time it holds again once %s closes the list over an emptied part",
    (key) => {
      showTime();
      act(() => {
        part("hours").focus();
      });
      empty(part("hours"));
      expect(part("hours").value).toBe("");

      press(key);

      expect(screen.queryByRole("listbox")).toBeNull();
      expect(part("hours").value).toBe("13");
      expect(heldMoment()).toEqual(NOW);
    },
  );

  it("change a part by the arrow keys, around the end of its values", () => {
    showTime(new Date(2026, 11, 22, 23, 59));
    act(() => {
      part("hours").focus();
    });
    press("ArrowUp", "ArrowRight", "ArrowUp");

    expect(heldMoment()).toEqual(new Date(2026, 11, 22, 0, 0));
  });

  it("pick a time from the list, none before the earliest", () => {
    showTime();
    act(() => {
      part("hours").focus();
    });
    expect(screen.getByRole("option", { name: "13:15" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("option", { name: "14:15" }));

    expect(heldMoment()).toEqual(new Date(2026, 11, 22, 14, 15));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
