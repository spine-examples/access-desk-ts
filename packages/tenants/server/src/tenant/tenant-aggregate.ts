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
import { Time } from "@spine-event-engine/core/time";
import { Aggregate, Assign, Throws, type EntityOptions } from "@spine-event-engine/server";
import type { TenantId } from "@access-desk/tenants-model/generated/accessdesk/tenants/identifiers_pb.js";
import type { RegisterTenant } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";
import {
  TenantRegisteredSchema,
  type TenantRegistered,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/events_pb.js";
import {
  TenantAlreadyRegistered,
  TenantDatabaseMissing,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/rejections.js";
import { TenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/tenant_pb.js";
import { TenantDatabaseMissingError, type TenantStorage } from "./tenant-storage.js";

/**
 * The tenant of an organization.
 *
 * Access Desk keeps the organization's data in it and takes its work there.
 *
 * The application administrator registers the tenant once. That prepares its
 * storage, and then the organization can be created in it.
 */
export class TenantAggregate extends Aggregate<TenantId, typeof TenantSchema> {
  /** The storage of the tenants. */
  readonly #storage: TenantStorage;

  constructor(options: EntityOptions<TenantId, typeof TenantSchema>, storage: TenantStorage) {
    super(options);
    this.#storage = storage;
  }

  /**
   * Registers the tenant, once its storage is prepared.
   *
   * Registering the tenant again is rejected with `TenantAlreadyRegistered`.
   * Registering the tenant of an organization that has no database yet is
   * rejected with `TenantDatabaseMissing`.
   */
  @Assign
  @Throws(TenantAlreadyRegistered, TenantDatabaseMissing)
  async registerTenant(_command: RegisterTenant): Promise<TenantRegistered> {
    if (this.version.number > 0) {
      throw TenantAlreadyRegistered.create({ id: this.id });
    }
    try {
      await this.#storage.prepare(this.id);
    } catch (error) {
      if (error instanceof TenantDatabaseMissingError) {
        throw TenantDatabaseMissing.create({ id: this.id });
      }
      throw error;
    }
    this.update((draft) => {
      draft.id = this.id;
    });
    return create(TenantRegisteredSchema, { id: this.id, whenRegistered: Time.currentTime() });
  }
}
