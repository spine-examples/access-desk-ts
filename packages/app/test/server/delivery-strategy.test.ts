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

import { TypeUrls } from "@spine-event-engine/core";
import { describe, expect, it } from "vitest";
import {
  OrganizationSchema,
  OrganizationViewSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";

import {
  IDENTITY,
  MEMBER_REGISTRATIONS,
  ORGANIZATION_IMPORTS,
  RESOURCES,
  RESOURCES_VIEWS,
  STRATEGY,
  TENANTS,
  placed,
  receiverId,
  shardsOf,
} from "./given/receivers.js";

describe("The shards of Access Desk should", () => {
  it("give Identity, the member registrations, the organization imports, and Tenants one shard each, and Resources and Resources views four each", () => {
    expect(STRATEGY.shardCount).toBe(12);
    expect(
      placed([
        ...IDENTITY,
        ...MEMBER_REGISTRATIONS,
        ...ORGANIZATION_IMPORTS,
        ...RESOURCES,
        ...RESOURCES_VIEWS,
        ...TENANTS,
      ]).every((shard) => shard.ofTotal === 12),
    ).toBe(true);
    expect(shardsOf(IDENTITY).size).toBe(1);
    expect(shardsOf(MEMBER_REGISTRATIONS).size).toBe(1);
    expect(shardsOf(ORGANIZATION_IMPORTS).size).toBe(1);
    expect(shardsOf(RESOURCES).size).toBe(4);
    expect(shardsOf(RESOURCES_VIEWS).size).toBe(4);
    expect(shardsOf(TENANTS).size).toBe(1);
  });

  it("keep every range apart from the others", () => {
    const ranges = [
      IDENTITY,
      MEMBER_REGISTRATIONS,
      ORGANIZATION_IMPORTS,
      RESOURCES,
      RESOURCES_VIEWS,
      TENANTS,
    ].map(shardsOf);

    const all = ranges.flatMap((range) => [...range]);
    expect(new Set(all).size).toBe(all.length);
    expect(Math.max(...all)).toBe(STRATEGY.shardCount - 1);
  });

  it("put a receiver in the same shard in every process", () => {
    const organization = TypeUrls.derive(OrganizationSchema);
    const view = TypeUrls.derive(OrganizationViewSchema);

    expect(STRATEGY.shardFor(receiverId("acme"), organization).index).toBe(5);
    expect(STRATEGY.shardFor(receiverId("globex"), organization).index).toBe(6);
    expect(STRATEGY.shardFor(receiverId("umbrella"), organization).index).toBe(3);
    expect(STRATEGY.shardFor(receiverId("acme"), view).index).toBe(8);
    expect(STRATEGY.shardFor(receiverId("globex"), view).index).toBe(9);
  });
});
