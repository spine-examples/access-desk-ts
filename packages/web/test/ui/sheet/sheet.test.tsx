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
import { narrowWorkspace, openPanel } from "./given/sheet.js";

describe("Sheet should", () => {
  let widen: () => void = () => undefined;

  afterEach(() => {
    widen();
  });

  it("stand beside the page without taking the focus from it", () => {
    const { opener } = openPanel();

    expect(screen.getByRole("dialog").matches(":modal")).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("move the focus to its title once the button that led to a step is gone", () => {
    const { show } = openPanel();
    screen.getByRole("button", { name: "Request access" }).focus();

    show("form");

    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Request access" }));
  });

  it("leave the focus the person holds elsewhere as a step changes", () => {
    const { opener, show } = openPanel();

    show("form");

    expect(document.activeElement).toBe(opener);
  });

  it("return the focus it held to the element that opened it", () => {
    const { opener, show } = openPanel();
    screen.getByLabelText("Justification").focus();

    show(undefined);

    expect(document.activeElement).toBe(opener);
  });

  it("cover a narrow workspace as a modal dialog that Escape closes", () => {
    widen = narrowWorkspace();
    const close = vi.fn();
    openPanel(close);
    const panel = screen.getByRole("dialog");
    expect(panel.matches(":modal")).toBe(true);
    expect(panel.contains(document.activeElement)).toBe(true);

    fireEvent(panel, new Event("cancel", { cancelable: true }));

    expect(close).toHaveBeenCalledOnce();
  });

  it("close by its button", () => {
    const close = vi.fn();
    openPanel(close);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(close).toHaveBeenCalledOnce();
  });
});
