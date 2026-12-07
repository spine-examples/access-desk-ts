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
  type BoundedContextBuilder,
  type StandSubscriptionRegistry,
} from "@spine-event-engine/server";
import { TenantAggregate } from "./tenant/tenant-aggregate.js";
import type { TenantStorage } from "./tenant/tenant-storage.js";
import { TenantViewProjection } from "./tenant/tenant-view-projection.js";

/** The settings the Tenants context is assembled with. */
export interface TenantsContextOptions {
  /** The storage each registered tenant keeps its data in. */
  readonly storage: TenantStorage;
  /** The store of the subscriptions to the context. */
  readonly subscriptions?: StandSubscriptionRegistry;
}

/**
 * The Tenants bounded context keeps the tenant of each organization Access
 * Desk serves.
 *
 * It is single-tenant itself, and registers the tenants the Resources bounded
 * context works in.
 */
export const TenantsContext = {
  /**
   * Declares the context, for an application to build.
   *
   * @param options The settings to assemble the context with.
   * @returns The declaration of the Tenants bounded context.
   */
  create(options: TenantsContextOptions): BoundedContextBuilder {
    const context = BoundedContext.singleTenant("Tenants")
      .add(TenantAggregate, {
        onCreate: (entity) => new TenantAggregate(entity, options.storage),
      })
      .add(TenantViewProjection);
    if (options.subscriptions !== undefined) {
      context.withSubscriptionRegistry(options.subscriptions);
    }
    return context;
  },
};
