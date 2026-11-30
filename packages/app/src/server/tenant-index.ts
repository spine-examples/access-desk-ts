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

import { PersistentTenantIndex } from "@spine-event-engine/server";
import { StorageGroup, type StorageFactory } from "@spine-event-engine/storage";

/**
 * The tenant index of Access Desk, with a tenant for each organization.
 *
 * It is the one list of the organizations. The application server keeps it in
 * its shared database, and takes only what is given in a tenant of the index.
 */
export const AccessDeskTenantIndex = {
  /**
   * Opens the tenant index kept in the storage.
   *
   * Every process that opens it over the same database shares its tenants.
   *
   * @param storage The storage of the application server.
   * @returns The open tenant index.
   */
  async open(storage: StorageFactory): Promise<PersistentTenantIndex> {
    return await PersistentTenantIndex.create({
      storageFactory: storage,
      group: new StorageGroup("tenants"),
    });
  },
};
