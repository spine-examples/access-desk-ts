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
import { Paths } from "../../../src/features/member/paths.js";
import { grant } from "../../domain/given/grants.js";
import { NOW } from "../../domain/given/now.js";
import { requestFromApproval } from "../../domain/given/requests.js";

describe("Paths should", () => {
  it("lead to an open request among the open ones, and to a finished one in the history", () => {
    expect(Paths.request(requestFromApproval(3_600))).toBe("/requests?request=request-1");
    expect(Paths.request(requestFromApproval(3_600, AccessRequestStatus.DENIED))).toBe(
      "/requests/history?request=request-1",
    );
  });

  it("lead to a grant that gives access now or later among those, and to an ended one in the history", () => {
    const active = grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z");
    const later = grant("2026-12-14T09:00:00Z", "2027-01-14T09:00:00Z");
    const ended = grant("2026-12-03T10:00:00Z", "2026-12-03T14:00:00Z");

    expect(Paths.grant(active, NOW)).toBe("/access?grant=grant-1");
    expect(Paths.grant(later, NOW)).toBe("/access?grant=grant-1");
    expect(Paths.grant(ended, NOW)).toBe("/access/history?grant=grant-1");
  });
});
