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
import { TypeUrls } from "@spine-event-engine/core";
import { UserIdSchema } from "@spine-event-engine/proto";
import {
  QueryIdSchema,
  QuerySchema,
  TargetSchema,
  type Query,
} from "@spine-event-engine/proto/client";
import { SignalMetadata } from "@spine-event-engine/server";
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";
import {
  TenantViewSchema,
  type TenantView,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/tenant_pb.js";

import { TenantRegisteredSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/events_pb.js";
import {
  TenantAlreadyRegisteredSchema,
  TenantDatabaseMissingSchema,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/rejections_pb.js";

import { browserClient, organizationId, post, read, type Acting, type Running } from "./gateway.js";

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

/** Asks for every registered tenant, naming no organization. */
function everyTenant(person: string): Query {
  return create(QuerySchema, {
    id: create(QueryIdSchema, { value: `tenants-${crypto.randomUUID()}` }),
    target: create(TargetSchema, {
      type: TypeUrls.derive(TenantViewSchema),
      criterion: { case: "includeAll", value: true },
    }),
    context: new SignalMetadata().actorContext({
      actor: create(UserIdSchema, { value: person }),
    }),
  });
}

/** Reads the registered tenants through the gateway, naming no organization. */
export function readTenants(running: Running, as: Acting): Promise<TenantView[] | "refused"> {
  return read(running, namingNoOrganization(as), TenantViewSchema, everyTenant(as.person));
}

/**
 * Registers the tenant of an organization through the gateway, and waits until
 * the registration ends.
 *
 * Answers with the name of the event or rejection the registration ended
 * with, `refused` when the gateway refused the command, or `undefined` when
 * nothing came within fifteen seconds.
 */
export async function registerTenantAndWatch(
  running: Running,
  as: Acting,
  organization: string,
): Promise<string | undefined> {
  const client = browserClient(running, namingNoOrganization(as));
  try {
    const posted = await client
      .onBehalfOf(as.person)
      .postAndSubscribe(
        RegisterTenantSchema,
        create(RegisterTenantSchema, { id: { organization: organizationId(organization) } }),
        {
          events: [TenantRegisteredSchema],
          rejections: [TenantAlreadyRegisteredSchema, TenantDatabaseMissingSchema],
          firstUpdateTimeoutMs: 15_000,
          onFirstUpdateTimeout: (subscription) => subscription.cancel(),
        },
      );
    if (posted.kind !== "accepted") {
      return "refused";
    }
    for await (const delivery of posted.subscription.updates) {
      if (delivery.kind === "update" && delivery.update.update.case === "eventUpdates") {
        const [first] = delivery.update.update.value.event;
        if (first?.message !== undefined) {
          return first.message.typeUrl.split(".").pop();
        }
      }
    }
    return undefined;
  } finally {
    await client.close();
  }
}
