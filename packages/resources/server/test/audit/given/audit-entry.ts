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

import { create, type Message, type MessageShape } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { AnyPacker, SignalEnvelopes, TypeUrls } from "@spine-event-engine/core";
import { Time } from "@spine-event-engine/core/time";
import {
  CommandIdSchema,
  EventContextSchema,
  MessageIdSchema,
  type MessageId,
} from "@spine-event-engine/proto";
import type { BoundedContext } from "@spine-event-engine/server";
import { type BlackBox, type BlackBoxScope } from "@spine-event-engine/testing";
import {
  AuditEntrySchema,
  type AuditEntry,
} from "@access-desk/resources-model/generated/accessdesk/resources/audit/audit_entry_pb.js";
import { ResourceIdSchema } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { RegisterResourceSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_commands_pb.js";
import { ResourceRegisteredSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_events_pb.js";
import {
  organizationId,
  readAll,
  readWhere,
  tenant,
  testActorContext,
} from "../../given/resources-context.js";

/** Reads the whole audit trail of the organization. */
export function readAuditTrail(reader: BlackBoxScope): Promise<AuditEntry[]> {
  return readAll(reader, AuditEntrySchema, "audit-trail");
}

/** Reads the audit trail of one resource. */
export function readAuditTrailOf(reader: BlackBoxScope, resource: string): Promise<AuditEntry[]> {
  return readWhere(
    reader,
    AuditEntrySchema,
    "audit-trail-of-resource",
    "resource",
    ResourceIdSchema,
    create(ResourceIdSchema, { uuid: resource }),
  );
}

/** An entry of the audit trail, with the event it keeps. */
export interface Recorded<Schema extends GenMessage<Message>> {
  /** The entry. */
  readonly entry: AuditEntry;
  /** The event the entry keeps. */
  readonly event: MessageShape<Schema>;
}

/** The names of the events some entries keep, such as `AccessGrantRevoked`. */
export function eventsOf(entries: readonly AuditEntry[]): string[] {
  return entries.map((entry) => {
    const url = entry.event?.typeUrl ?? "";
    return url.slice(url.lastIndexOf(".") + 1);
  });
}

/** The entries that keep an event of one type, each with that event. */
function recordedOf<Schema extends GenMessage<Message>>(
  rows: readonly AuditEntry[],
  schema: Schema,
): Recorded<Schema>[] {
  return rows.flatMap((entry) => {
    const event = entry.event === undefined ? undefined : AnyPacker.tryUnpack(entry.event, schema);
    return event === undefined ? [] : [{ entry, event }];
  });
}

/** Waits until the audit trail holds an entry of an event. */
export async function awaitEntry<Schema extends GenMessage<Message>>(
  box: BlackBox,
  reader: BlackBoxScope,
  schema: Schema,
  accept: (event: MessageShape<Schema>) => boolean = () => true,
): Promise<Recorded<Schema>> {
  const matching = (rows: AuditEntry[]): Recorded<Schema>[] =>
    recordedOf(rows, schema).filter(({ event }) => accept(event));
  const [found] = matching(
    await box.eventually(
      () => readAuditTrail(reader),
      (rows) => matching(rows).length > 0,
    ),
  );
  if (found === undefined) {
    throw new Error(`The audit trail holds no entry of ${schema.typeName}.`);
  }
  return found;
}

/** Waits until the audit trail holds a number of entries of one kind of event. */
export async function awaitEntries(
  box: BlackBox,
  reader: BlackBoxScope,
  schema: GenMessage<Message>,
  times: number,
): Promise<AuditEntry[]> {
  const of = (rows: AuditEntry[]): AuditEntry[] =>
    recordedOf(rows, schema).map(({ entry }) => entry);
  return of(
    await box.eventually(
      () => readAuditTrail(reader),
      (rows) => of(rows).length >= times,
    ),
  );
}

/** A command to register a resource, to use as what led to an action. */
export function registrationCommand(uuid: string): MessageId {
  return create(MessageIdSchema, {
    id: AnyPacker.pack(CommandIdSchema, create(CommandIdSchema, { uuid })),
    typeUrl: TypeUrls.derive(RegisterResourceSchema),
  });
}

/** The change of a resource an action records. */
export interface Recording {
  /** The identifier of the resource that changed. */
  readonly by: string;
  /** The number of times the resource had changed before. */
  readonly version: number;
  /** The cause of the change. */
  readonly cause: MessageId;
}

/** The time to wait for the audit trail of a built context, in milliseconds. */
const PATIENCE_MS = 20_000;

/**
 * Waits until the audit trail of a built context holds a number of entries of
 * one kind of event, reading the context's views directly.
 */
export async function awaitRecorded(
  context: BoundedContext,
  schema: GenMessage<Message>,
  times: number,
): Promise<AuditEntry[]> {
  const deadline = Date.now() + PATIENCE_MS;
  for (;;) {
    const rows = await context.stand().readAllVersioned(AuditEntrySchema, { tenantId: tenant() });
    const entries = recordedOf(
      rows.map(({ state }) => state),
      schema,
    ).map(({ entry }) => entry);
    if (entries.length >= times || Date.now() >= deadline) {
      return entries;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/**
 * Records that a resource was registered, as its registration would.
 *
 * The test picks the change and its cause, to set up cases the real flow
 * never produces.
 */
export async function recordRegistered(
  context: BoundedContext,
  resource: string,
  recording: Recording,
): Promise<void> {
  const producer = create(ResourceIdSchema, { uuid: recording.by });
  await context.eventBus().post(
    SignalEnvelopes.event({
      context: create(EventContextSchema, {
        timestamp: Time.currentTime(),
        producerId: AnyPacker.pack(ResourceIdSchema, producer),
        version: { number: recording.version },
        origin: {
          case: "pastMessage",
          value: { message: recording.cause, actorContext: testActorContext() },
        },
      }),
      schema: ResourceRegisteredSchema,
      message: create(ResourceRegisteredSchema, {
        id: { uuid: resource },
        organization: { value: organizationId },
      }),
    }),
  );
}
