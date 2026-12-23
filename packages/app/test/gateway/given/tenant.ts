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
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";

import { TenantRegisteredSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/events_pb.js";
import {
  TenantAlreadyRegisteredSchema,
  TenantDatabaseMissingSchema,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/rejections_pb.js";

import { organizationId, post, postAndWatch, type Acting, type Running } from "./gateway.js";

/** Registers the tenant of an organization through the gateway, in a request that names no organization. */
export function registerTenant(running: Running, as: Acting, organization: string) {
  return post(
    running,
    namingNoOrganization(as),
    RegisterTenantSchema,
    create(RegisterTenantSchema, { id: { organization: organizationId(organization) } }),
  );
}

/** Acts as somebody in requests that name no organization. */
function namingNoOrganization(as: Acting): Acting {
  return { ...(as.token === undefined ? {} : { token: as.token }), person: as.person };
}

/**
 * Registers the tenant of an organization through the gateway, and waits until
 * the registration ends.
 *
 * Answers as {@link postAndWatch} does.
 */
export function registerTenantAndWatch(
  running: Running,
  as: Acting,
  organization: string,
): Promise<string | undefined> {
  return postAndWatch(
    running,
    namingNoOrganization(as),
    RegisterTenantSchema,
    create(RegisterTenantSchema, { id: { organization: organizationId(organization) } }),
    [TenantRegisteredSchema, TenantAlreadyRegisteredSchema, TenantDatabaseMissingSchema],
  );
}
