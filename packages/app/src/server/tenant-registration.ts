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
import { TenantIdSchema } from "@spine-event-engine/proto";
import { Client, DatabaseError } from "pg";
import { Storage, type ServerDatabases } from "../storage.js";
import { AccessDesk } from "./access-desk.js";

/** The error code PostgreSQL returns when rejecting a connection to a non-existent database. */
const MISSING_DATABASE = "3D000";

/** The refusal to register a tenant. */
export class TenantRegistrationRefused extends Error {
  override readonly name = "TenantRegistrationRefused";
}

/** The registration of the tenant of an organization. */
export const TenantRegistration = {
  /**
   * Registers the tenant of an organization.
   *
   * 1. Checks the organization's identifier.
   * 2. Checks that the organization's database exists.
   * 3. Assembles the application for administrative work, creates the tables
   *    of the tenant in the database, and checks them against the model.
   * 4. Adds the tenant to the tenant index.
   *
   * Registering a tenant again changes nothing.
   *
   * @param databases The databases the application server keeps its data in.
   * @param organization The organization's identifier.
   * @throws TenantRegistrationRefused if the identifier is refused, or the database does not exist.
   */
  async register(databases: ServerDatabases, organization: string): Promise<void> {
    await checkDatabaseOf(databases, organization);
    const tenant = create(TenantIdSchema, { kind: { case: "value", value: organization } });
    const application = await AccessDesk.assembleForAdministration({
      storage: await Storage.openServer(databases),
    });
    try {
      await application.createStorageStructures(tenant);
      await application.checkStructureCompatibility(tenant);
      await application.tenantIndex().keep(tenant);
    } finally {
      await application.close();
    }
  },
};

/**
 * Checks the identifier of an organization, and that its database exists.
 *
 * @param databases The databases the application server keeps its data in.
 * @param organization The organization's identifier.
 * @throws TenantRegistrationRefused if the identifier is refused, or the database does not exist.
 */
async function checkDatabaseOf(databases: ServerDatabases, organization: string): Promise<void> {
  let url: string;
  try {
    url = Storage.organizationDatabase(databases, organization);
  } catch (error) {
    throw new TenantRegistrationRefused(error instanceof Error ? error.message : String(error));
  }
  const client = new Client({ connectionString: url });
  try {
    await client.connect();
  } catch (error) {
    if (error instanceof DatabaseError && error.code === MISSING_DATABASE) {
      const database = decodeURIComponent(new URL(url).pathname.slice(1));
      throw new TenantRegistrationRefused(
        `The database of organization ${organization}, "${database}", does not exist. ` +
          "Create it, then register the tenant.",
      );
    }
    throw error;
  } finally {
    await client.end();
  }
}
