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
import type { TenantIndex } from "@spine-event-engine/server";
import { Client } from "pg";
import type { TenantStorage } from "@access-desk/tenants-server";
import type { OrganizationId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";
import {
  TenantIdSchema,
  type TenantId,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/identifiers_pb.js";
import {
  TenantViewSchema,
  type TenantView,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/tenant_pb.js";

import { eventually, give, type Hosted, type ServerStorage } from "./hosted.js";

// Imported from compiled output, like the contexts the server assembles.
type AppModule = typeof import("../../../dist/src/index.js");

/**
 * Counts the tables in the database of an organization.
 *
 * @param storage The storage of the application server.
 * @param organization The organization's identifier.
 * @returns The number of tables outside the catalogs of PostgreSQL.
 */
export async function tablesOf(storage: ServerStorage, organization: string): Promise<number> {
  const app: AppModule = await import("../../../dist/src/index.js");
  const client = new Client({
    connectionString: app.Storage.organizationDatabase(storage.settings, organization),
  });
  await client.connect();
  try {
    const counted = await client.query<{ count: string }>(
      "SELECT count(*) FROM information_schema.tables " +
        "WHERE table_schema NOT IN ('pg_catalog', 'information_schema')",
    );
    return Number(counted.rows[0]?.count ?? 0);
  } finally {
    await client.end();
  }
}

/**
 * Waits for an attempt that is to fail.
 *
 * @param attempt The attempt.
 * @returns The error it failed with, or `undefined` when it did not.
 */
export async function refusalOf(attempt: Promise<unknown>): Promise<Error | undefined> {
  try {
    await attempt;
    return undefined;
  } catch (error) {
    return error as Error;
  }
}

/**
 * Lists how many times the tenant index of a running application server keeps
 * an organization.
 *
 * @param index The tenant index.
 * @param organization The organization's identifier.
 * @returns The number of its tenants in the index.
 */
export async function keptTimes(
  index: Pick<TenantIndex, "all">,
  organization: string,
): Promise<number> {
  const tenants = await index.all();
  return tenants.filter(
    (tenant) => tenant.kind.case === "value" && tenant.kind.value === organization,
  ).length;
}

/** Creates the storage of the tenants of a running application server. */
export async function tenantStorageOf(hosted: Hosted): Promise<TenantStorage> {
  const app: AppModule = await import("../../../dist/src/index.js");
  return app.ApplicationTenantStorage.of(() => hosted.application);
}

/** Builds the ID of an organization's tenant. */
export function tenantIdOf(organization: OrganizationId): TenantId {
  return create(TenantIdSchema, { organization });
}

/** Sends `RegisterTenant` for an organization to a running application server. */
export async function registerTenant(hosted: Hosted, organization: OrganizationId): Promise<void> {
  await give(
    hosted.tenants,
    RegisterTenantSchema,
    create(RegisterTenantSchema, { id: tenantIdOf(organization) }),
    { actor: "application-administrator" },
  );
}

/** Waits until the tenant of an organization is listed, and returns its view. */
export async function tenantViewOf(
  hosted: Hosted,
  organization: OrganizationId,
): Promise<TenantView | undefined> {
  return await eventually(
    () => hosted.tenants.stand().read(TenantViewSchema, tenantIdOf(organization), {}),
    (view) => view !== undefined,
  );
}
