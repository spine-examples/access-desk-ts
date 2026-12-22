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
import { describe, expect, it } from "vitest";
import { RESOURCE, extensionOf, grantOf, openHolding, requestOf } from "../../app/given/records.js";
import { badgesIn } from "./given/catalog.js";

describe("ResourceAccessBadges should", () => {
  it("show each access level once, and name the rest of the level in its hint", async () => {
    await openHolding("/catalog", {
      resources: [RESOURCE],
      grants: [grantOf("Read", 3, 4), grantOf("Read", -1, 1)],
      requests: [requestOf("Write")],
    });

    const [read, write, ...others] = badgesIn(screen.getByRole("table"));
    expect(others).toEqual([]);
    expect(read?.words).toBe("Read");
    expect(read?.hint).toMatch(/^Active until .+\. Also scheduled from .+ until .+\.$/u);
    expect(write?.words).toBe("Write");
    expect(write?.hint).toMatch(/^Requested for 1 day from the approval\./u);
  });

  it("join an extension that waits to the active access it extends", async () => {
    const active = grantOf("Read", -1, 1);
    await openHolding("/catalog", {
      resources: [RESOURCE],
      grants: [active],
      requests: [extensionOf(active, 2)],
    });

    const badges = badgesIn(screen.getByRole("table"));
    expect(badges.map(({ words }) => words)).toEqual(["Read"]);
    expect(badges[0]?.hint).toMatch(/^Active until .+\. Extension requested until .+\./u);
  });

  it("name the level of an extension that waits while its access has ended", async () => {
    const ended = grantOf("Read", -2, -1);
    await openHolding("/catalog", {
      resources: [RESOURCE],
      grants: [ended],
      requests: [extensionOf(ended, 2)],
    });

    const badges = badgesIn(screen.getByRole("table"));
    expect(badges.map(({ words }) => words)).toEqual(["Read"]);
    expect(badges[0]?.hint).toMatch(/^Extension requested until .+\./u);
  });
});
