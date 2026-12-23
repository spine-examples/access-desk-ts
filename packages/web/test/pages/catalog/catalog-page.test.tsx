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

import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RESOURCE, openHolding } from "../../app/given/records.js";
import {
  fillIn,
  openAtMock,
  openOver,
  panel,
  pressIn,
  rowsShown,
  stopMocks,
} from "../../app/given/workspace.js";
import { ScriptedServer } from "../../given/scripted-server.js";

describe("CatalogPage should", () => {
  afterEach(stopMocks);

  it("keep the resources whose name or description holds the words, and count them", async () => {
    const router = await openAtMock("/catalog");
    expect(rowsShown()).toHaveLength(8);

    await fillIn(document.body, "Filter by name or description", " customers ");

    expect(rowsShown()).toEqual([
      "Customer support desk",
      "Payments console",
      "Production database",
    ]);
    expect(screen.getByRole("status").textContent).toBe("3 of 8 resources");
    expect(router.state.location.search).toBe("?find=+customers+");
  });

  it("count one resource as one, and none until the catalog is read", async () => {
    await openOver(new ScriptedServer().request, "/catalog");
    expect(screen.getByText("Reading the catalog…")).toBeDefined();
    expect(screen.queryByText(/\d resource/u)).toBeNull();
    cleanup();

    await openHolding("/catalog", { resources: [RESOURCE] });
    expect(screen.getByText("1 resource")).toBeDefined();
  });

  it("keep the resources of a category", async () => {
    const router = await openAtMock("/catalog");

    await fillIn(document.body, "Category", "Data");

    expect(rowsShown()).toEqual(["Analytics warehouse", "Production database"]);
    expect(router.state.location.search).toBe("?category=Data");
  });

  it("list every resource for a category of the address there is none of", async () => {
    await openAtMock("/catalog?category=Elsewhere");

    expect(rowsShown()).toHaveLength(8);
    expect(screen.getByLabelText<HTMLSelectElement>("Category").value).toBe("");
  });

  it("tell that the organization has no resources yet", async () => {
    await openHolding("/catalog", {});

    expect(screen.getByText("Your organization has no resources yet.")).toBeDefined();
  });

  it("tell that no resource matches the filters", async () => {
    await openAtMock("/catalog?find=nothing");

    expect(screen.getByText("No resource matches the filters.")).toBeDefined();
  });

  it("open the panel of a resource, keep it in the address, and close it", async () => {
    const router = await openAtMock("/catalog?category=Data");

    fireEvent.click(screen.getByRole("button", { name: "Production database" }));
    const details = await panel("Resource details");
    expect(within(details).getByRole("heading", { name: "Production database" })).toBeDefined();
    expect(router.state.location.search).toMatch(/^\?category=Data&resource=/u);

    await pressIn(details, "Close");
    expect(router.state.location.search).toBe("?category=Data");
  });
});
