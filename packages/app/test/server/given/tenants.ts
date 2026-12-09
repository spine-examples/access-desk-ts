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
import { Client } from "pg";
import type { TenantProvisioning } from "@access-desk/tenants-server";
import type { OrganizationId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";
import {
  TenantIdSchema,
  type TenantId,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/identifiers_pb.js";

import { give, type Hosted, type ServerStorage } from "./hosted.js";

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

/** Creates the provisioning of the tenants of a running application server. */
export async function tenantProvisioningOf(hosted: Hosted): Promise<TenantProvisioning> {
  const app: AppModule = await import("../../../dist/src/index.js");
  return app.ApplicationTenantProvisioning.of(() => hosted.application);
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
