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

import { act, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GIVE_A_REASON, PICK_LEVEL, blankForm } from "./given/use-form.js";

describe("useForm should", () => {
  afterEach(cleanup);

  it("show the error of a field once the person went through it", () => {
    const form = blankForm();
    expect(form.current.valid).toBe(false);
    expect(form.current.fields.justification.error).toBeUndefined();

    act(() => {
      form.current.fields.justification.touch();
    });

    expect(form.current.fields.justification.error).toBe(GIVE_A_REASON);
  });

  it("show the error of a field once the person changed it, and none once it is right", () => {
    const form = blankForm();

    act(() => {
      form.current.fields.justification.change(" ");
    });
    expect(form.current.fields.justification.error).toBe(GIVE_A_REASON);

    act(() => {
      form.current.fields.justification.change("Draw the new icons.");
    });
    expect(form.current.fields.justification.error).toBeUndefined();
  });

  it("show at once the error of a field its model checks at once", () => {
    expect(blankForm().current.fields.level.error).toBe(PICK_LEVEL);
  });

  it("take in several fields changed in one step, and be valid once all of them are right", () => {
    const form = blankForm();

    act(() => {
      form.current.fields.level.change("Viewer");
      form.current.fields.justification.change("Draw the new icons.");
    });

    expect(form.current.values).toEqual({
      level: "Viewer",
      justification: "Draw the new icons.",
    });
    expect(form.current.valid).toBe(true);
  });

  it("forget the values and the errors shown once cleared", () => {
    const form = blankForm();
    act(() => {
      form.current.fields.level.change("Viewer");
      form.current.fields.justification.touch();
    });

    act(() => {
      form.current.clear();
    });

    expect(form.current.values).toEqual({ level: "", justification: "" });
    expect(form.current.fields.justification.error).toBeUndefined();
  });
});
