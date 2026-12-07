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

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { TenantRegisteredSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/events_pb.js";
import {
  TenantAlreadyRegisteredSchema,
  TenantDatabaseMissingSchema,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/rejections_pb.js";

import {
  actor,
  closeTenantsBlackBoxes,
  expectRejection,
  loadTenantsContext,
  recordEvents,
  tenantsBlackBox,
} from "../given/tenants-context.js";
import { givenTenantStorage, organizationId, registerTenant } from "./given/tenant.js";

beforeAll(loadTenantsContext, 30_000);
afterEach(closeTenantsBlackBoxes);

describe("TenantAggregate should", () => {
  describe("handle 'RegisterTenant', and", () => {
    it("emit 'TenantRegistered', once the storage of the tenant is prepared", async () => {
      const storage = givenTenantStorage();
      const box = await tenantsBlackBox(storage);
      const scope = box.onBehalfOf(actor);
      const registered = await recordEvents(scope, TenantRegisteredSchema);

      expect((await registerTenant(scope)).kind).toBe("ok");

      const event = await registered.waitFor(box);
      expect(event.id?.organization?.value).toBe(organizationId);
      expect(event.whenRegistered).toBeDefined();
      expect(storage.prepared).toEqual([organizationId]);
      await registered.cancel();
    });

    it("reject registering the tenant again with 'TenantAlreadyRegistered'", async () => {
      const storage = givenTenantStorage();
      const box = await tenantsBlackBox(storage);
      const scope = box.onBehalfOf(actor);
      const registered = await recordEvents(scope, TenantRegisteredSchema);
      await registerTenant(scope);
      await registered.waitFor(box);

      const rejection = await expectRejection(box, scope, TenantAlreadyRegisteredSchema, () =>
        registerTenant(scope),
      );

      expect(rejection.id?.organization?.value).toBe(organizationId);
      expect(storage.prepared).toEqual([organizationId]);
      await registered.cancel();
    });

    it("reject a tenant whose organization has no database with 'TenantDatabaseMissing', and register it once the database exists", async () => {
      const storage = givenTenantStorage(organizationId);
      const box = await tenantsBlackBox(storage);
      const scope = box.onBehalfOf(actor);

      const rejection = await expectRejection(box, scope, TenantDatabaseMissingSchema, () =>
        registerTenant(scope),
      );
      expect(rejection.id?.organization?.value).toBe(organizationId);
      expect(storage.prepared).toEqual([]);

      storage.createDatabase(organizationId);
      const registered = await recordEvents(scope, TenantRegisteredSchema);
      await registerTenant(scope);

      expect((await registered.waitFor(box)).id?.organization?.value).toBe(organizationId);
      expect(storage.prepared).toEqual([organizationId]);
      await registered.cancel();
    });
  });
});
