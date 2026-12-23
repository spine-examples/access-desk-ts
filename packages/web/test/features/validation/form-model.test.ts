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

import { describe, expect, it } from "vitest";
import { FormModels } from "../../../src/features/validation/form-model.js";
import { VISIT } from "./given/form-model.js";

describe("FormModels should", () => {
  it("open a form with the first value of each field", () => {
    expect(FormModels.initialValues(VISIT)).toEqual({
      guest: "",
      overnight: false,
      arrival: 1,
      departure: 1,
    });
  });

  it("name the first rule a field breaks, and no more", () => {
    const values = FormModels.initialValues(VISIT);

    expect(FormModels.errorsOf(VISIT, values)).toEqual({ guest: "Give a name." });
    expect(FormModels.errorsOf(VISIT, { ...values, guest: "J" })).toEqual({
      guest: "Give a full name.",
    });
    expect(FormModels.errorsOf(VISIT, { ...values, guest: "John" })).toEqual({});
  });

  it("check a field against another one, and only while the form asks for it", () => {
    const stay = { guest: "John", overnight: true, arrival: 3, departure: 2 };

    expect(FormModels.errorsOf(VISIT, stay)).toEqual({ departure: "Leave after you arrive." });
    expect(FormModels.errorsOf(VISIT, { ...stay, overnight: false })).toEqual({});
  });
});
