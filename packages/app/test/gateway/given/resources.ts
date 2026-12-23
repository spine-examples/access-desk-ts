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
import type { Any } from "@bufbuild/protobuf/wkt";
import { AnyPacker, Ordering } from "@spine-event-engine/core";
import { TopicSchema } from "@spine-event-engine/proto/client";
import { expect } from "vitest";
import { PersonIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestViewQuery } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_query.js";
import { SubmitAccessRequestSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import { AccessRequestSubmissionStartedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import { RequestAlreadyPendingSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import {
  AuditEntrySchema,
  type AuditEntry,
} from "@access-desk/resources-model/generated/accessdesk/resources/audit/audit_entry_pb.js";
import {
  AuditEntryQuery,
  AuditEntryQueryColumns,
} from "@access-desk/resources-model/generated/accessdesk/resources/audit/audit_entry_query.js";
import {
  AccessRequestIdSchema,
  ResourceIdSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { MemberAddedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import {
  MemberRegisteredSchema,
  MemberResolvedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import { OpenResourceForRequestsSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/commands_pb.js";
import { RegisterResourceSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_commands_pb.js";
import { ResourceCatalogItemSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { Sensitivity } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { stateOf } from "../../server/given/hosted.js";
import {
  afterwards,
  browserClient,
  eventually,
  everything,
  organizationId,
  post,
  postAndWatch,
  read,
  tenant,
  type Asking,
  type Running,
} from "./gateway.js";
import { givenMember } from "./membership.js";
import type { Signed } from "./sign-in.js";

/** Has an organization administrator of Acme register a resource. */
export function registerResource(
  running: Running,
  administrator: Signed,
  resource: string,
  organization = "acme",
  manager: string = administrator.person,
  name: string = resource,
): Promise<string> {
  return post(
    running,
    { ...administrator, organization: "acme" },
    RegisterResourceSchema,
    create(RegisterResourceSchema, {
      id: { uuid: resource },
      organization: organizationId(organization),
      name,
      description: `${resource} production`,
      category: "application",
      sensitivity: Sensitivity.RESTRICTED,
      manager: [{ uuid: manager }],
      accessLevel: [{ name: "Read", rank: 1 }],
      maximumDuration: { seconds: 3600n },
    }),
  );
}

/** Has an organization administrator of Acme register a resource described in five megabytes. */
export function registerOversizedResource(
  running: Running,
  administrator: Signed,
): Promise<string> {
  return post(
    running,
    { ...administrator, organization: "acme" },
    RegisterResourceSchema,
    create(RegisterResourceSchema, {
      id: { uuid: "oversized" },
      organization: organizationId("acme"),
      name: "oversized",
      description: "x".repeat(5 * 1024 * 1024),
      category: "application",
      sensitivity: Sensitivity.RESTRICTED,
      manager: [{ uuid: administrator.person }],
      accessLevel: [{ name: "Read", rank: 1 }],
      maximumDuration: { seconds: 3600n },
    }),
  );
}

/**
 * Reads the audit trail of an organization through the gateway as the browser
 * client does.
 */
export function readAuditTrail(
  running: Running,
  as: Signed,
  of?: string,
  organization = "acme",
): Promise<AuditEntry[] | "refused"> {
  const acting = { ...as, organization };
  return read(
    running,
    acting,
    AuditEntrySchema,
    of === undefined
      ? everything(AuditEntrySchema, acting)
      : AuditEntryQuery.create()
          .resource()
          .is(create(ResourceIdSchema, { uuid: of }))
          .orderBy(AuditEntryQueryColumns.when, Ordering.descending)
          .build(),
  );
}

/** Reads what one person did in Acme through the gateway, the latest first. */
export function readAuditTrailOfActor(
  running: Running,
  as: Signed,
  actor: string,
): Promise<AuditEntry[] | "refused"> {
  return read(
    running,
    { ...as, organization: "acme" },
    AuditEntrySchema,
    AuditEntryQuery.create()
      .actor()
      .is(create(PersonIdSchema, { uuid: actor }))
      .orderBy(AuditEntryQueryColumns.when, Ordering.descending)
      .build(),
  );
}

/** Reads the events the entries of the audit trail keep. */
export const AuditTrail = {
  /** Names the event an entry keeps, such as `ResourceRegistered`. */
  eventOf(entry: { readonly event?: Any | undefined }): string {
    const url = entry.event?.typeUrl ?? "";
    return url.slice(url.lastIndexOf(".") + 1);
  },

  /**
   * Finds the person whose registration as a member an entry of the
   * organization's audit trail records, once the registration knows them.
   */
  memberIn(entry: { readonly event?: Any | undefined }): string | undefined {
    const { event } = entry;
    if (event === undefined) {
      return undefined;
    }
    const member =
      AnyPacker.tryUnpack(event, MemberResolvedSchema) ??
      AnyPacker.tryUnpack(event, MemberAddedSchema) ??
      AnyPacker.tryUnpack(event, MemberRegisteredSchema);
    return member?.person?.uuid;
  },
};

/** Reads a resource of an organization's catalog, as the application server holds it. */
export function catalogItem(running: Running, organization: string, resource: string) {
  return stateOf(
    running.resources.stand(),
    ResourceCatalogItemSchema,
    create(ResourceIdSchema, { uuid: resource }),
    { tenantId: tenant(organization) },
  );
}

/**
 * Has `noah` administer Acme, register the payroll resource he manages, and
 * open it for requests.
 */
export async function givenOpenResource(running: Running): Promise<Signed> {
  const noah = await givenMember(running, "noah", "acme");
  expect(await registerResource(running, noah, "payroll")).toBe("ok");
  const catalogued = () => catalogItem(running, "acme", "payroll");
  await eventually(catalogued, (item) => item !== undefined);
  expect(
    await post(
      running,
      { ...noah, organization: "acme" },
      OpenResourceForRequestsSchema,
      create(OpenResourceForRequestsSchema, { id: { uuid: "payroll" } }),
    ),
  ).toBe("ok");
  await eventually(catalogued, (item) => item?.policy?.openForRequests === true);
  return noah;
}

/**
 * Has an organization administrator of Acme register payroll, then register a
 * second resource under the same name with another manager, and waits until the
 * second registration fails.
 */
export async function givenFailedRegistration(
  running: Running,
  administrator: Signed,
  manager: Signed,
): Promise<void> {
  expect(await registerResource(running, administrator, "payroll")).toBe("ok");
  await registrationEnded(running, administrator, "payroll", "ResourceRegistered");
  expect(
    await registerResource(
      running,
      administrator,
      "payroll-again",
      "acme",
      manager.person,
      "payroll",
    ),
  ).toBe("ok");
  await registrationEnded(running, administrator, "payroll-again", "ResourceRegistrationFailed");
}

/** Waits until the audit trail of Acme records how the registration of a resource ended. */
async function registrationEnded(
  running: Running,
  administrator: Signed,
  resource: string,
  ending: string,
): Promise<void> {
  const ended = (entries: AuditEntry[] | "refused") =>
    entries !== "refused" && entries.some((entry) => AuditTrail.eventOf(entry) === ending);
  const entries = await eventually(() => readAuditTrail(running, administrator, resource), ended);
  if (!ended(entries)) {
    throw new Error(`The registration of ${resource} did not end with ${ending}.`);
  }
}

/** Has somebody open a resource of Acme for requests. */
export function openForRequests(running: Running, as: Signed, resource: string): Promise<string> {
  return post(
    running,
    { ...as, organization: "acme" },
    OpenResourceForRequestsSchema,
    create(OpenResourceForRequestsSchema, { id: { uuid: resource } }),
  );
}

/** Has somebody ask for a minute of read access to payroll. */
export function submitRequest(
  running: Running,
  as: { readonly token?: string; readonly person: string },
  id: string,
  claimed: { readonly requester?: string; readonly organization?: string } = {},
): Promise<string> {
  return post(
    running,
    { ...as, organization: claimed.organization ?? "acme" },
    SubmitAccessRequestSchema,
    submission(id, claimed.requester ?? as.person),
  );
}

/**
 * Has a member of Acme ask for a minute of read access to payroll, and waits
 * until the server starts to check the request or rejects it.
 *
 * Answers as {@link postAndWatch} does.
 */
export function submitRequestAndWatch(
  running: Running,
  as: Signed,
  id: string,
): Promise<string | undefined> {
  return postAndWatch(
    running,
    { ...as, organization: "acme" },
    SubmitAccessRequestSchema,
    submission(id, as.person),
    [AccessRequestSubmissionStartedSchema, RequestAlreadyPendingSchema],
  );
}

/** Builds the command that asks for a minute of read access to payroll. */
function submission(id: string, requester: string) {
  return create(SubmitAccessRequestSchema, {
    id: { uuid: id },
    requester: { uuid: requester },
    resource: { uuid: "payroll" },
    accessLevel: { name: "Read", rank: 1 },
    justification: "Need payroll review",
    period: { kind: { case: "immediateDuration", value: { seconds: 60n } } },
  });
}

/** Reads a request of an organization, as the application server holds it. */
export function accessRequest(running: Running, organization: string, id: string) {
  return stateOf(
    running.resources.stand(),
    AccessRequestViewSchema,
    create(AccessRequestIdSchema, { uuid: id }),
    { tenantId: tenant(organization) },
  );
}

/**
 * The requests a browser asks for: the person's requests, everything of the
 * organization, those a given person made, or those for a given resource.
 */
export type RequestsAsked =
  "own" | "all" | { readonly requester: string } | { readonly resource: string };

/** Reads requests through the gateway as the browser client does. */
export function readRequests(
  running: Running,
  as: Signed,
  asked: RequestsAsked = "own",
  organization = "acme",
): Promise<AccessRequestView[] | "refused"> {
  const acting = { ...as, organization };
  const requestedBy = (person: string): Asking =>
    AccessRequestViewQuery.create()
      .requester()
      .is(create(PersonIdSchema, { uuid: person }))
      .build();
  const asking: Asking =
    asked === "own"
      ? requestedBy(as.person)
      : asked === "all"
        ? everything(AccessRequestViewSchema, acting)
        : "requester" in asked
          ? requestedBy(asked.requester)
          : AccessRequestViewQuery.create()
              .resource()
              .is(create(ResourceIdSchema, { uuid: asked.resource }))
              .build();
  return read(running, acting, AccessRequestViewSchema, asking);
}

/** The updates a browser has received while it watches the catalog of an organization. */
export interface Watched {
  /** The resources it received news of, in the order they came. */
  readonly received: string[];
  /** Waits until the browser receives news of a resource. */
  hears(resource: string, patienceMs?: number): Promise<boolean>;
  /** Waits until the browser receives nothing more, because its stream has ended. */
  stops(): Promise<boolean>;
}

/**
 * Watches the catalog of an organization through the gateway as the browser
 * client does. The watching is closed when the test is over.
 */
export async function watchCatalog(
  running: Running,
  as: Signed,
  organization = "acme",
): Promise<Watched> {
  const acting = { ...as, organization };
  const client = browserClient(running, acting);
  afterwards(() => client.close().catch(() => undefined));
  const subscription = await client.onBehalfOf(as.person).createSubscription(
    create(TopicSchema, {
      id: { value: `catalog-${crypto.randomUUID()}` },
      target: [
        {
          type: ResourceCatalogItemSchema.typeName,
          criterion: { case: "includeAll", value: true },
        },
      ],
    }),
    { kind: "entity", queryOnReconnect: () => everything(ResourceCatalogItemSchema, acting) },
  );
  const received: string[] = [];
  let ended = false;
  void (async () => {
    try {
      for await (const delivery of subscription.updates) {
        if (delivery.kind !== "update" || delivery.update.update.case !== "entityUpdates") {
          continue;
        }
        for (const { kind } of delivery.update.update.value.update) {
          const item =
            kind.case === "state"
              ? AnyPacker.tryUnpack(kind.value, ResourceCatalogItemSchema)
              : undefined;
          if (item?.id !== undefined) {
            received.push(item.id.uuid);
          }
        }
      }
    } catch {
      // A stream the gateway ended is one the browser receives nothing more on.
    } finally {
      ended = true;
    }
  })();
  await subscription.activate();
  return {
    received,
    hears: (resource, patienceMs) =>
      eventually(
        () => Promise.resolve(received.includes(resource)),
        (heard) => heard,
        patienceMs,
      ),
    stops: () =>
      eventually(
        () => Promise.resolve(ended),
        (stopped) => stopped,
      ),
  };
}

/**
 * Waits until a browser really receives what it watches.
 *
 * A subscription reports only what happens after it has opened all the way to
 * the application server, which is a moment after the browser's call returns.
 * So an organization administrator registers resources until the browser hears
 * of one.
 */
export async function givenTold(
  running: Running,
  administrator: Signed,
  watched: Watched,
): Promise<void> {
  const probes: string[] = [];
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const probe = `probe-${crypto.randomUUID()}`;
    probes.push(probe);
    expect(await registerResource(running, administrator, probe)).toBe("ok");
    const heard = await eventually(
      () => Promise.resolve(probes.some((sent) => watched.received.includes(sent))),
      (any) => any,
      500,
    );
    if (heard) {
      return;
    }
  }
  throw new Error("The browser never received what it watches.");
}
