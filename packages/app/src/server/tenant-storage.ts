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
import type { Application } from "@spine-event-engine/server";
import { TenantDatabaseMissingError, type TenantStorage } from "@access-desk/tenants-server";

/** The error code PostgreSQL returns when rejecting a connection to a non-existent database. */
const MISSING_DATABASE = "3D000";

/** The storage of the tenants of the running application. */
export const ApplicationTenantStorage = {
  /**
   * Creates the storage of the tenants of an application.
   *
   * Preparing a tenant creates its tables in the organization's database,
   * checks them against the model, and adds the tenant to the tenant index.
   * Every worker of the application server takes the tenant's messages from
   * then on.
   *
   * @param application Returns the application, once it is built.
   * @returns The storage of the tenants.
   */
  of(application: () => Application): TenantStorage {
    return {
      prepare: async (tenantId) => {
        const organization = tenantId.organization?.value;
        if (organization === undefined) {
          throw new Error("The tenant to prepare names no organization.");
        }
        const tenant = create(TenantIdSchema, { kind: { case: "value", value: organization } });
        const running = application();
        try {
          await running.createStorageStructures(tenant);
        } catch (error) {
          if (missingDatabase(error)) {
            throw new TenantDatabaseMissingError(tenantId, { cause: error });
          }
          throw error;
        }
        await running.checkStructureCompatibility(tenant);
        await running.tenantIndex().keep(tenant);
      },
    };
  },
};

/** Checks whether an error, or any of its causes, says the database does not exist. */
function missingDatabase(error: unknown): boolean {
  let cause = error;
  while (cause instanceof Error) {
    if ("code" in cause && cause.code === MISSING_DATABASE) {
      return true;
    }
    cause = cause.cause;
  }
  return false;
}
