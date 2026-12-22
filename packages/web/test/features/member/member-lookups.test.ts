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
import { MemberLookups } from "../../../src/features/member/member-lookups.js";
import { openResource } from "../../domain/given/resources.js";
import { RESOURCE, extensionOf, grantBy, newAccess } from "./given/member-lookups.js";

describe("MemberLookups should", () => {
  it("find nothing until the records are read", () => {
    expect(MemberLookups.ofCatalog(undefined).byId.size).toBe(0);
    expect(MemberLookups.ofRequests(undefined).byResource.size).toBe(0);
    expect(MemberLookups.ofGrants(undefined).byRequest.size).toBe(0);
  });

  it("find a resource by its identifier", () => {
    const resource = openResource();

    expect(MemberLookups.ofCatalog([resource]).byId.get("resource-1")).toBe(resource);
  });

  it("find the requests of a resource, in their order", () => {
    const latest = newAccess("request-2");
    const other = newAccess("request-3", "resource-2");
    const earliest = extensionOf("grant-1", "request-1");

    const found = MemberLookups.ofRequests([latest, other, earliest]);

    expect(found.byId.get("request-3")).toBe(other);
    expect(found.byResource.get(RESOURCE)).toEqual([latest, earliest]);
  });

  it("find the extensions of a grant, and the latest of them that still waits", () => {
    const waiting = extensionOf("grant-1", "request-3");
    const checked = extensionOf("grant-1", "request-2", AccessRequestStatus.SUBMISSION_STARTED);
    const denied = extensionOf("grant-1", "request-1", AccessRequestStatus.DENIED);
    const finished = extensionOf("grant-2", "request-0", AccessRequestStatus.APPROVED);

    const found = MemberLookups.ofRequests([waiting, checked, denied, finished, newAccess("new")]);

    expect(found.extensionsByGrant.get("grant-1")).toEqual([waiting, checked, denied]);
    expect(found.openExtensionByGrant.get("grant-1")).toBe(waiting);
    expect(found.openExtensionByGrant.get("grant-2")).toBeUndefined();
  });

  it("find a grant by the request that gave it, and by each that extended it", () => {
    const grant = grantBy("request-1", "grant-1", ["request-2", "request-3"]);
    const other = grantBy("request-4", "grant-2");

    const found = MemberLookups.ofGrants([grant, other]);

    expect(found.byId.get("grant-2")).toBe(other);
    expect(found.byResource.get(RESOURCE)).toEqual([grant, other]);
    expect(found.byRequest.get("request-1")).toBe(grant);
    expect(found.byRequest.get("request-3")).toBe(grant);
    expect(found.byRequest.get("request-4")).toBe(other);
  });
});
