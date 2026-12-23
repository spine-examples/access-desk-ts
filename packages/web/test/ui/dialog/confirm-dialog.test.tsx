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
import { askToCancel } from "./given/confirm-dialog.js";

describe("ConfirmDialog should", () => {
  it("open over the page with the focus on the button that keeps things as they are", () => {
    const { dialog } = askToCancel();

    expect(dialog.matches(":modal")).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep request" }));
  });

  it("do the action by its button", () => {
    const { act, keep } = askToCancel();

    fireEvent.click(screen.getByRole("button", { name: "Cancel request" }));

    expect(act).toHaveBeenCalledOnce();
    expect(keep).not.toHaveBeenCalled();
  });

  it("step back when the browser closes it on Escape", () => {
    const { dialog, act, keep } = askToCancel();

    dialog.close();

    expect(keep).toHaveBeenCalledOnce();
    expect(act).not.toHaveBeenCalled();
  });

  it("step back on a click beside it, but not on one inside it", () => {
    const { dialog, keep } = askToCancel();

    fireEvent.click(screen.getByText("No manager decides on it."));
    expect(keep).not.toHaveBeenCalled();

    fireEvent.click(dialog);
    expect(keep).toHaveBeenCalledOnce();
  });

  it("close without stepping back once the page closes it", () => {
    const { dialog, close, keep } = askToCancel();

    close();

    expect(dialog.open).toBe(false);
    expect(keep).not.toHaveBeenCalled();
  });
});
