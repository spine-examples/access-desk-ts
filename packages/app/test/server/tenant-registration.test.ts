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
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";

import { closeAfterTest, closeOpened } from "./given/closing.js";
import {
  givenDatabaseOf,
  givenOrganization,
  givenRunningServer,
  givenServerStorage,
  organizationView,
  tenant,
} from "./given/hosted.js";
import { keptTimes, outOfReach, refusalOf, runRegisterTenant, tablesOf } from "./given/tenants.js";

type AppModule = typeof import("../../dist/src/index.js");
let app: AppModule;
beforeAll(async () => {
  app = await import("../../dist/src/index.js");
});

afterEach(closeOpened);

describe("The registration of a tenant should", () => {
  it("create the tables of the organization, and let a running application server take it, once or again", async () => {
    const server = await givenRunningServer();
    await givenDatabaseOf(server.storage, "initech");
    const initech = create(OrganizationIdSchema, { value: "initech" });

    await app.TenantRegistration.register(server.storage.settings, "initech");
    await app.TenantRegistration.register(server.storage.settings, "initech");

    expect(await tablesOf(server.storage, "initech")).toBeGreaterThan(0);
    expect(await server.tenantIndex.contains(tenant(initech))).toBe(true);
    await givenOrganization(server, initech);
    expect((await organizationView(server, initech))?.name).toBe("initech");
  });

  it("change nothing when the tenant is registered again", async () => {
    const server = await givenRunningServer();
    await givenDatabaseOf(server.storage, "initech");
    const initech = create(OrganizationIdSchema, { value: "initech" });
    await app.TenantRegistration.register(server.storage.settings, "initech");
    await givenOrganization(server, initech);
    const tables = await tablesOf(server.storage, "initech");

    await app.TenantRegistration.register(server.storage.settings, "initech");

    expect(await tablesOf(server.storage, "initech")).toBe(tables);
    expect(await keptTimes(server.tenantIndex, "initech")).toBe(1);
    expect((await organizationView(server, initech))?.name).toBe("initech");
  });

  it("fail with no refusal when the database server is out of reach", async () => {
    const storage = await givenServerStorage();
    closeAfterTest(() => storage.drop());

    const failure = await refusalOf(
      app.TenantRegistration.register(outOfReach(storage), "initech"),
    );

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(app.TenantRegistrationRefused);
  });

  it("refuse an organization whose database does not exist, or whose identifier is refused", async () => {
    const storage = await givenServerStorage();
    closeAfterTest(() => storage.drop());

    const missing = await refusalOf(app.TenantRegistration.register(storage.settings, "initech"));
    const unfit = await refusalOf(
      app.TenantRegistration.register(storage.settings, "Initech Corp"),
    );

    expect(missing).toBeInstanceOf(app.TenantRegistrationRefused);
    expect(missing?.message).toMatch(/does not exist/);
    expect(unfit).toBeInstanceOf(app.TenantRegistrationRefused);
    expect(unfit?.message).toMatch(/lower-case Latin letters/);
  });

  it("end the register-tenant script with 2 when no organization is named", async () => {
    const ended = await runRegisterTenant();

    expect(ended.code).toBe(2);
    expect(ended.error).toMatch(/Name the organization/);
  });

  it("end the register-tenant script with 1 and the reason when the identifier is refused", async () => {
    const ended = await runRegisterTenant("Initech Corp");

    expect(ended.code).toBe(1);
    expect(ended.error).toMatch(/lower-case Latin letters/);
  });
});
