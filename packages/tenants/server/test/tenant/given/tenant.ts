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
import type { BlackBox, BlackBoxScope } from "@spine-event-engine/testing";
import type { TenantId } from "@access-desk/tenants-model/generated/accessdesk/tenants/identifiers_pb.js";
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";
import {
  TenantViewSchema,
  type TenantView,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/tenant_pb.js";

import { readAll, tenantsModule } from "../../given/tenants-context.js";

type TenantStorage = import("../../../dist/src/index.js").TenantStorage;

/** The organization whose tenant the tests register, unless they name another. */
export const organizationId = "initech";

/** A stand-in for the storage of the tenants. */
export interface StandInStorage extends TenantStorage {
  /** The organizations whose tenants were prepared, as many times as they were. */
  readonly prepared: readonly string[];
  /** Creates the missing database of an organization. */
  createDatabase(organization: string): void;
}

/**
 * Stands in for the storage of the tenants.
 *
 * Every organization has a database, unless the test leaves it without one.
 */
export function givenTenantStorage(...withoutDatabase: string[]): StandInStorage {
  const missing = new Set(withoutDatabase);
  const prepared: string[] = [];
  return {
    prepared,
    createDatabase: (organization) => {
      missing.delete(organization);
    },
    prepare: (tenant: TenantId) => {
      const organization = tenant.organization?.value ?? "";
      if (missing.has(organization)) {
        const { TenantDatabaseMissingError } = tenantsModule();
        return Promise.reject(new TenantDatabaseMissingError(tenant));
      }
      prepared.push(organization);
      return Promise.resolve();
    },
  };
}

/** Posts `RegisterTenant` for the tenant of an organization. */
export function registerTenant(scope: BlackBoxScope, organization: string = organizationId) {
  return scope.post(
    RegisterTenantSchema,
    create(RegisterTenantSchema, { id: { organization: { value: organization } } }),
  );
}

/** Waits until the tenant of an organization is listed, and returns it. */
export async function awaitTenantView(
  box: BlackBox,
  scope: BlackBoxScope,
  organization: string = organizationId,
): Promise<TenantView> {
  const tenants = await box.eventually(
    () => readAll(scope, TenantViewSchema, "query-tenant-view"),
    (rows) => rows.some((view) => view.id?.organization?.value === organization),
  );
  const found = tenants.find((view) => view.id?.organization?.value === organization);
  if (found === undefined) {
    throw new Error(`The tenant of organization "${organization}" is not listed.`);
  }
  return found;
}
