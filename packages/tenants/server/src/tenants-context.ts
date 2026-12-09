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

import "../generated/spine-bootstrap.js";
import {
  BoundedContext,
  PersistentTenantIndex,
  type BoundedContextBuilder,
  type StandSubscriptionRegistry,
  type TenantIndex,
} from "@spine-event-engine/server";
import { StorageGroup, type StorageFactory } from "@spine-event-engine/storage";
import { TenantAggregate } from "./tenant/tenant-aggregate.js";
import type { TenantProvisioning } from "./tenant/tenant-provisioning.js";

/** The settings the Tenants context is assembled with. */
export interface TenantsContextOptions {
  /** The storage of the application server, where the context keeps the tenant index. */
  readonly storage: StorageFactory;
  /** The provisioning of the registered tenants with a place for their data. */
  readonly provisioning: TenantProvisioning;
  /** The store of the subscriptions to the context. */
  readonly subscriptions?: StandSubscriptionRegistry;
}

/** The Tenants bounded context, declared for an application to build, with its tenant index. */
export interface DeclaredTenantsContext {
  /** The declaration of the context. */
  readonly context: BoundedContextBuilder;
  /** The tenant index the context lists each registered tenant in. */
  readonly index: TenantIndex;
}

/**
 * The Tenants bounded context keeps the tenant of each organization Access
 * Desk serves.
 *
 * It is single-tenant itself, and registers the tenants the Resources bounded
 * context works in. It lists each tenant it registers in the tenant index of
 * the application.
 */
export const TenantsContext = {
  /**
   * Declares the context, for an application to build, and opens its tenant index.
   *
   * @param options The settings to assemble the context with.
   * @returns The declaration of the Tenants bounded context, with its tenant index.
   */
  async create(options: TenantsContextOptions): Promise<DeclaredTenantsContext> {
    const index = await PersistentTenantIndex.create({
      storageFactory: options.storage,
      group: new StorageGroup("accessdesk_tenants_index"),
    });
    const context = BoundedContext.singleTenant("Tenants").add(TenantAggregate, {
      onCreate: (entity) => new TenantAggregate(entity, options.provisioning, index),
    });
    if (options.subscriptions !== undefined) {
      context.withSubscriptionRegistry(options.subscriptions);
    }
    return { context, index };
  },
};
