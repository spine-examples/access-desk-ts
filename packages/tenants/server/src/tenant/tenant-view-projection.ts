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

import { Projection, Subscribe } from "@spine-event-engine/server";
import type { TenantId } from "@access-desk/tenants-model/generated/accessdesk/tenants/identifiers_pb.js";
import type { TenantRegistered } from "@access-desk/tenants-model/generated/accessdesk/tenants/events_pb.js";
import { TenantViewSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/tenant_pb.js";

/** The registered tenants of organizations. */
export class TenantViewProjection extends Projection<TenantId, typeof TenantViewSchema> {
  /** Creates the view of a registered tenant. */
  @Subscribe
  onTenantRegistered(event: TenantRegistered): void {
    this.update((draft) => {
      draft.whenRegistered = event.whenRegistered;
    });
  }
}
