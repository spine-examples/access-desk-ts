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

import { create } from "@bufbuild/protobuf";
import { afterEach, describe, expect, it } from "vitest";
import { TenantDatabaseMissingError } from "@access-desk/tenants-server";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";

import { closeOpened } from "./given/closing.js";
import {
  givenDatabaseOf,
  givenOrganization,
  givenRunningServer,
  organizationView,
  tenant,
} from "./given/hosted.js";
import { keptTimes, refusalOf, tablesOf, tenantIdOf, tenantStorageOf } from "./given/tenants.js";

afterEach(closeOpened);

describe("The storage of the tenants should", () => {
  it("create the tables of the organization, and let the running application server take it, once or again", async () => {
    const server = await givenRunningServer();
    await givenDatabaseOf(server.storage, "initech");
    const initech = create(OrganizationIdSchema, { value: "initech" });
    const storage = await tenantStorageOf(server);

    await storage.prepare(tenantIdOf(initech));
    await storage.prepare(tenantIdOf(initech));

    expect(await tablesOf(server.storage, "initech")).toBeGreaterThan(0);
    expect(await server.tenantIndex.contains(tenant(initech))).toBe(true);
    expect(await keptTimes(server.tenantIndex, "initech")).toBe(1);
    await givenOrganization(server, initech);
    expect((await organizationView(server, initech))?.name).toBe("initech");
  });

  it("change nothing when the tenant is prepared again", async () => {
    const server = await givenRunningServer();
    await givenDatabaseOf(server.storage, "initech");
    const initech = create(OrganizationIdSchema, { value: "initech" });
    const storage = await tenantStorageOf(server);
    await storage.prepare(tenantIdOf(initech));
    await givenOrganization(server, initech);
    const tables = await tablesOf(server.storage, "initech");

    await storage.prepare(tenantIdOf(initech));

    expect(await tablesOf(server.storage, "initech")).toBe(tables);
    expect(await keptTimes(server.tenantIndex, "initech")).toBe(1);
    expect((await organizationView(server, initech))?.name).toBe("initech");
  });

  it("fail with `TenantDatabaseMissingError`, and keep no tenant, when the organization has no database", async () => {
    const server = await givenRunningServer();
    const initech = create(OrganizationIdSchema, { value: "initech" });
    const storage = await tenantStorageOf(server);

    const failure = await refusalOf(storage.prepare(tenantIdOf(initech)));

    expect(failure).toBeInstanceOf(TenantDatabaseMissingError);
    expect(failure?.message).toMatch(/initech does not exist/);
    expect(await server.tenantIndex.contains(tenant(initech))).toBe(false);
  });
});
