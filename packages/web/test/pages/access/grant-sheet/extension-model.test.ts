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
import { ExtensionModel } from "../../../../src/pages/access/grant-sheet/extension-model.js";
import { grant } from "../../../domain/given/grants.js";
import { openResource } from "../../../domain/given/resources.js";
import { FIVE_DAYS, OPENED, errorsOf, extensionBy } from "./given/extension-model.js";

describe("ExtensionModel should", () => {
  it("open a form that asks for nothing but a justification", () => {
    expect(errorsOf(OPENED)).toEqual({ justification: "Give a justification." });
  });

  it("open with all the time the access may still get when that is less than an hour", () => {
    const almostSevenDays = grant("2026-12-10T10:00:00Z", "2026-12-17T09:30:00Z");

    expect(ExtensionModel.of(almostSevenDays, openResource()).duration.initial).toEqual({
      amount: "30",
      unit: "minutes",
    });
  });

  it("ask for a minute at least", () => {
    for (const amount of ["0", "", "abc"]) {
      expect(errorsOf(extensionBy(amount, "hours"))).toEqual({
        duration: "Give a minute at least.",
      });
    }
  });

  it("keep the whole access within the longest the resource allows", () => {
    expect(ExtensionModel.roomSeconds(FIVE_DAYS, openResource())).toBe(2 * 86_400);
    expect(errorsOf(extensionBy("3", "days"))).toEqual({
      duration: "Give 2 days at most: this access may last 7 days in all.",
    });
    expect(errorsOf(extensionBy("2", "days"))).toEqual({});
  });

  it("leave no room once the access lasts the longest the resource allows", () => {
    const sevenDays = grant("2026-12-10T10:00:00Z", "2026-12-17T10:00:00Z");
    expect(ExtensionModel.roomSeconds(sevenDays, openResource())).toBe(0);
  });

  it("leave no room once less than a minute may be added", () => {
    const almostSevenDays = grant("2026-12-10T10:00:30Z", "2026-12-17T10:00:00Z");
    expect(ExtensionModel.roomSeconds(almostSevenDays, openResource())).toBe(0);
  });

  it("find the end the access gets once a manager approves", () => {
    expect(ExtensionModel.proposedEnd({ amount: "1", unit: "hours" }, FIVE_DAYS)).toEqual(
      new Date("2026-12-15T11:00:00Z"),
    );
    expect(ExtensionModel.proposedEnd({ amount: "0", unit: "hours" }, FIVE_DAYS)).toBeUndefined();
  });
});
