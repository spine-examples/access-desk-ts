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
import { afterEach, describe, expect, it } from "vitest";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { openHolding } from "../../app/given/records.js";
import { openAtMock, panel, rowsShown, stopMocks } from "../../app/given/workspace.js";
import { grants, linesOf, namesIn, requests } from "./given/dashboard.js";

describe("DashboardPage should", () => {
  afterEach(stopMocks);

  it("list the access that ends and starts first, and the requests that changed last", async () => {
    await openAtMock("/");

    expect(namesIn("Ending soon")).toEqual(["Staging cluster", "Source repositories"]);
    expect(namesIn("Starting soon")).toEqual(["Production database"]);
    expect(namesIn("Open requests")).toEqual(["Staging cluster", "Analytics warehouse"]);
  });

  it("name who finished a request and when", async () => {
    await openAtMock("/");

    const [canceled, approved] = linesOf("Recently finished").map((line) => line.textContent);
    expect(canceled).toMatch(/You canceled it, .*\d\d:\d\d/u);
    expect(approved).toMatch(/jane\.roe@acme\.example, .*\d\d:\d\d/u);
  });

  it("list no more than each card holds, whatever the member has", async () => {
    await openHolding("/", {
      grants: [...grants(5, -1), ...grants(4, 1)],
      requests: [
        ...requests(6, AccessRequestStatus.PENDING),
        ...requests(3, AccessRequestStatus.CANCELED),
      ],
    });

    expect(linesOf("Ending soon")).toHaveLength(4);
    expect(linesOf("Starting soon")).toHaveLength(3);
    expect(linesOf("Open requests")).toHaveLength(5);
    expect(linesOf("Recently finished")).toHaveLength(2);
  });

  it("invite a member without access and requests to the catalog", async () => {
    await openHolding("/", {});

    expect(screen.getByText(/You have no active or scheduled access/u)).toBeDefined();
    expect(screen.queryByRole("region", { name: /^Starting soon/u })).toBeNull();
    expect(screen.queryByRole("region", { name: /^Recently finished/u })).toBeNull();
  });

  it("lead from the scheduled access to all of it", async () => {
    await openAtMock("/");

    fireEvent.click(screen.getByRole("link", { name: "All scheduled access" }));

    expect(await screen.findByRole("heading", { level: 1, name: "My access" })).toBeDefined();
    expect(rowsShown()).toEqual(["Production database"]);
  });

  it("open the grant of a line on its page", async () => {
    const router = await openAtMock("/");

    fireEvent.click(linesOf("Ending soon")[0] ?? document.body);

    expect(await panel("Access details")).toBeDefined();
    expect(router.state.location.pathname).toBe("/access");
  });

  it("give the keyboard one stop at each line", async () => {
    await openAtMock("/");

    for (const line of linesOf("Open requests")) {
      expect(line.querySelectorAll("[tabindex], a, button")).toHaveLength(0);
    }
  });
});
