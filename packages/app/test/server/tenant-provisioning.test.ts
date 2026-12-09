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
import { refusalOf, tablesOf, tenantProvisioningOf } from "./given/tenants.js";

afterEach(closeOpened);

describe("The provisioning of the tenants should", () => {
  it("create the tables of the organization, once or again, and leave listing the tenant to the Tenants bounded context", async () => {
    const server = await givenRunningServer();
    await givenDatabaseOf(server.storage, "initech");
    const initech = create(OrganizationIdSchema, { value: "initech" });
    const provisioning = await tenantProvisioningOf(server);

    await provisioning.provision(tenant(initech));
    await provisioning.provision(tenant(initech));

    expect(await tablesOf(server.storage, "initech")).toBeGreaterThan(0);
    expect(await server.tenantIndex.contains(tenant(initech))).toBe(false);
  });

  it("change nothing when the tenant is provisioned again", async () => {
    const server = await givenRunningServer();
    await givenDatabaseOf(server.storage, "initech");
    const initech = create(OrganizationIdSchema, { value: "initech" });
    const provisioning = await tenantProvisioningOf(server);
    await provisioning.provision(tenant(initech));
    await server.tenantIndex.keep(tenant(initech));
    await givenOrganization(server, initech);
    const tables = await tablesOf(server.storage, "initech");

    await provisioning.provision(tenant(initech));

    expect(await tablesOf(server.storage, "initech")).toBe(tables);
    expect((await organizationView(server, initech))?.name).toBe("initech");
  });

  it("fail with `TenantDatabaseMissingError` when the organization has no database", async () => {
    const server = await givenRunningServer();
    const initech = create(OrganizationIdSchema, { value: "initech" });
    const provisioning = await tenantProvisioningOf(server);

    const failure = await refusalOf(provisioning.provision(tenant(initech)));

    expect(failure).toBeInstanceOf(TenantDatabaseMissingError);
    expect(failure?.message).toMatch(/initech does not exist/);
  });
});
