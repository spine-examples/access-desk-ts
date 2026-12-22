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
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Grants } from "../../../src/domain/grants.js";
import { GrantTimes } from "../../../src/features/grants/grant-times.js";
import { grant } from "../../domain/given/grants.js";
import { NOW } from "../../domain/given/now.js";
import { extensionUntil } from "../../domain/given/requests.js";

describe("GrantTimes should", () => {
  it("count the time left of active access, and the share of it that passed", () => {
    const active = grant("2026-12-11T15:00:00Z", "2026-12-11T16:20:00Z");

    expect(GrantTimes.of(active, undefined, NOW)).toEqual({
      words: "40 min left",
      used: 0.5,
      added: undefined,
      hint: Grants.standing(active, NOW),
    });
  });

  it("count the time before scheduled access starts, and no share of it", () => {
    const later = grant("2026-12-14T15:40:00Z", "2027-01-14T09:00:00Z");

    expect(GrantTimes.of(later, undefined, NOW)).toEqual({
      words: "Starts in 3 days",
      hint: Grants.standing(later, NOW),
    });
  });

  it("add the time an extension that waits asks for", () => {
    const active = grant("2026-12-11T15:00:00Z", "2026-12-11T16:20:00Z");
    const extension = extensionUntil("2026-12-11T17:40:00Z");

    expect(GrantTimes.of(active, extension, NOW)).toEqual({
      words: "40 min left",
      used: 0.25,
      added: {
        until: new Date("2026-12-11T17:40:00Z"),
        length: "1 hour 20 minutes",
        share: 0.5,
        status: AccessRequestStatus.PENDING,
      },
      hint: Grants.standing(active, NOW, extension),
    });
  });

  it("add nothing for an extension the access already got", () => {
    const extended = grant("2026-12-11T15:00:00Z", "2026-12-11T16:20:00Z");

    const time = GrantTimes.of(extended, extensionUntil("2026-12-11T16:20:00Z"), NOW);

    expect(time.added).toBeUndefined();
    expect(time.used).toBe(0.5);
  });
});
