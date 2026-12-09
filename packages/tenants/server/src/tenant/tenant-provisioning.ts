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

import type { TenantId } from "@spine-event-engine/proto";

/**
 * The provisioning of the tenants with a place for their data.
 */
export interface TenantProvisioning {
  /**
   * Provisions a tenant with a place for its data.
   *
   * Creates the tables of the tenant in the database of its organization, and
   * checks them against the model. Provisioning a tenant again changes nothing.
   *
   * @param tenant The tenant, as the framework names it.
   * @throws TenantDatabaseMissingError if the organization has no database yet.
   * @throws Error if the tenant could not be provisioned just now.
   */
  provision(tenant: TenantId): Promise<void>;
}

/** The organization of a tenant has no database yet. */
export class TenantDatabaseMissingError extends Error {
  override readonly name = "TenantDatabaseMissingError";

  /**
   * @param tenant The tenant, as the framework names it.
   * @param options The cause of the error.
   */
  constructor(tenant: TenantId, options?: ErrorOptions) {
    const organization = tenant.kind.case === "value" ? tenant.kind.value : "";
    super(`The database of organization ${organization} does not exist.`, options);
  }
}
