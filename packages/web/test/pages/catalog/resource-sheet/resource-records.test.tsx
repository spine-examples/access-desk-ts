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

import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { describe, expect, it } from "vitest";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Moments } from "../../../../src/domain/time.js";
import { openHolding } from "../../../app/given/records.js";
import { panel } from "../../../app/given/workspace.js";
import { RESOURCE, grantOf, inDays, linesIn, requestOf } from "../given/catalog.js";

describe("ResourceRecords should", () => {
  it("list the history from what ended last, a revoked access by its revocation", async () => {
    await openHolding("/catalog?resource=resource-1", {
      resources: [RESOURCE],
      grants: [
        grantOf("Revoked level", -10, 20, {
          revoked: true,
          whenRevoked: timestampFromDate(inDays(-5)),
        }),
        grantOf("Ended level", -10, -3),
      ],
      requests: [
        requestOf("Denied level", {
          status: AccessRequestStatus.DENIED,
          whenDecided: timestampFromDate(inDays(-4)),
        }),
        requestOf("Canceled level", {
          status: AccessRequestStatus.CANCELED,
          whenCanceled: timestampFromDate(inDays(-2)),
        }),
      ],
    });

    const lines = linesIn(await panel("Resource details"), "History");
    expect(lines.map((line) => /^\w+ level/u.exec(line)?.[0])).toEqual([
      "Canceled level",
      "Ended level",
      "Denied level",
      "Revoked level",
    ]);
    expect(lines[0]).toContain(Moments.day(inDays(-2), new Date()));
  });

  it("list active access before scheduled access, and the first of each level before the rest", async () => {
    await openHolding("/catalog?resource=resource-1", {
      resources: [RESOURCE],
      grants: [grantOf("Read", 5, 6), grantOf("Write", 2, 3), grantOf("Read", -1, 1)],
    });

    const lines = linesIn(await panel("Resource details"), "Your access");
    expect(lines.map((line) => /^(?:Read|Write)/u.exec(line)?.[0])).toEqual([
      "Read",
      "Write",
      "Read",
    ]);
    expect(lines[0]).toMatch(/Active$/u);
    expect(lines[2]).toMatch(/Scheduled$/u);
  });
});
