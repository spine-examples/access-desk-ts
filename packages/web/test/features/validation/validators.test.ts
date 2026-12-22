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
import { Validators } from "../../../src/features/validation/validators.js";

describe("Validators should", () => {
  it("let a text pass once it holds more than spaces", () => {
    const rule = Validators.notBlank("Give a name.");

    expect(rule(" ", {})).toBe("Give a name.");
    expect(rule("Design", {})).toBeUndefined();
  });

  it("let a duration pass from a minute on", () => {
    const rule = Validators.minuteAtLeast("Too short.");

    expect(rule({ amount: "0", unit: "days" }, {})).toBe("Too short.");
    expect(rule({ amount: "1", unit: "minutes" }, {})).toBeUndefined();
  });

  it("let a duration pass up to the longest, and any duration without one", () => {
    const [hour, day] = [
      { amount: "1", unit: "hours" } as const,
      { amount: "1", unit: "days" } as const,
    ];

    expect(Validators.atMost(3_600, "Too long.")(hour, {})).toBeUndefined();
    expect(Validators.atMost(3_600, "Too long.")(day, {})).toBe("Too long.");
    expect(Validators.atMost(undefined, "Too long.")(day, {})).toBeUndefined();
  });
});
