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

import type { TenantId } from "@access-desk/tenants-model/generated/accessdesk/tenants/identifiers_pb.js";

/** The storage of the tenants. */
export interface TenantStorage {
  /**
   * Prepares the storage of a tenant.
   *
   * From then on, Access Desk takes the work of its organization. Preparing a
   * tenant again changes nothing.
   *
   * @param tenant The ID of the tenant.
   * @throws TenantDatabaseMissingError if the organization has no database yet.
   * @throws Error if the storage could not be prepared just now.
   */
  prepare(tenant: TenantId): Promise<void>;
}

/** The organization of a tenant has no database yet. */
export class TenantDatabaseMissingError extends Error {
  override readonly name = "TenantDatabaseMissingError";

  /**
   * @param tenant The ID of the tenant.
   * @param options The cause of the error.
   */
  constructor(tenant: TenantId, options?: ErrorOptions) {
    super(
      `The database of organization ${tenant.organization?.value ?? ""} does not exist.`,
      options,
    );
  }
}
