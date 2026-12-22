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
import { afterEach, describe, expect, it } from "vitest";
import { fillIn, followIn, openAtMock, rowsShown, stopMocks } from "../../app/given/workspace.js";

describe("AccessPage should", () => {
  afterEach(stopMocks);

  it("list the access that lasts or will start, and keep that of a status", async () => {
    await openAtMock("/access");
    expect(rowsShown().toSorted()).toEqual([
      "Production database",
      "Source repositories",
      "Staging cluster",
    ]);

    await fillIn(document.body, "Filter by status", "Scheduled");

    expect(rowsShown()).toEqual(["Production database"]);
    expect(screen.getByRole("status").textContent).toBe("1 of 3 grants");
  });

  it("lead to the ended access a search finds instead", async () => {
    const router = await openAtMock("/access?find=payments");
    expect(rowsShown()).toEqual([]);

    await followIn(document.body, "Show it");

    expect(await screen.findByRole("heading", { level: 1, name: "Access history" })).toBeDefined();
    expect(router.state.location.search).toBe("?find=payments");
    expect(rowsShown()).toEqual(["Payments console"]);
  });
});
