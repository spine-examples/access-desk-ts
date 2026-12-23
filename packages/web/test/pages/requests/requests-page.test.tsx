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
import { afterEach, describe, expect, it, vi } from "vitest";
import { RESOURCE, extensionOf, grantOf, openHolding } from "../../app/given/records.js";
import { followIn, openAtMock, rowsShown, stopMocks } from "../../app/given/workspace.js";
import { narrowScreen } from "../../ui/table/given/records-table.js";

describe("RequestsPage should", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    stopMocks();
  });

  it("list the open requests, and the finished ones on their own page", async () => {
    await openAtMock("/requests");
    expect(rowsShown().toSorted()).toEqual(["Analytics warehouse", "Staging cluster"]);

    await followIn(document.body, "History");

    expect(await screen.findByRole("heading", { level: 1, name: "Request history" })).toBeDefined();
    expect(rowsShown()).toHaveLength(7);
  });

  it("list an extension on a phone by its new end alone while its grant is unknown", async () => {
    narrowScreen();
    await openHolding("/requests", {
      resources: [RESOURCE],
      requests: [extensionOf(grantOf("Read", -1, 1), 2)],
    });

    expect(screen.getByText(/^Until /u)).toBeDefined();
  });

  it("lead to the finished requests a search finds instead", async () => {
    await openAtMock("/requests?find=production");
    expect(screen.getByText(/No open request matches the filter/u)).toBeDefined();

    await followIn(document.body, "Show them");

    await screen.findByRole("heading", { level: 1, name: "Request history" });
    expect(rowsShown()).toEqual(["Production database", "Production database"]);
  });
});
