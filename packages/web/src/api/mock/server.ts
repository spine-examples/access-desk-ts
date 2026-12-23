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

import { create, type MessageInitShape, type MessageShape } from "@bufbuild/protobuf";
import { timestampDate, timestampFromDate, type Any, type Timestamp } from "@bufbuild/protobuf/wkt";
import { Code, ConnectError } from "@connectrpc/connect";
import { AnyPacker, type MessageSchema } from "@spine-event-engine/core";
import {
  AccessGrantViewSchema,
  type AccessGrantView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import {
  CancelAccessRequestSchema,
  SubmitAccessExtensionRequestSchema,
  SubmitAccessRequestSchema,
  type CancelAccessRequest,
  type SubmitAccessExtensionRequest,
  type SubmitAccessRequest,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import {
  AccessExtensionRequestSubmissionStartedSchema,
  AccessRequestCanceledSchema,
  AccessRequestSubmissionStartedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import {
  RequestAlreadyDecidedSchema,
  RequestAlreadyPendingSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import {
  AccessRequestIdSchema,
  type AccessGrantId,
  type ResourceId,
} from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { OrganizationViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import { ResourceCatalogItemSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import {
  AccessRequestStatus,
  type AccessPeriod,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import type { MockPace } from "./pace.js";
import type { MockRecords } from "./records.js";
import type { MockSubscriptions } from "./subscriptions.js";

/**
 * The server of the mock, with the requests and grants of John Doe changed by the commands they send.
 *
 * A request is pending a moment after it is submitted. A manager of the
 * resource approves it after a pause, unless they cancel it first. The mock
 * rejects only the commands the pages let them send in vain: a request for a
 * resource another request already waits for, and the cancellation of a
 * request that was decided meanwhile.
 */
export class MockServer {
  readonly #records: MockRecords;
  readonly #requests: Map<string, AccessRequestView>;
  readonly #grants: Map<string, AccessGrantView>;
  readonly #subscriptions: MockSubscriptions;
  readonly #pace: MockPace;
  /** The steps of the work waiting for their pauses to pass. */
  readonly #timers = new Set<ReturnType<typeof setTimeout>>();

  /**
   * Creates the server.
   *
   * @param records The records to start with.
   * @param subscriptions The subscriptions the changes go to.
   * @param pace The pauses between the steps of the work.
   */
  constructor(records: MockRecords, subscriptions: MockSubscriptions, pace: MockPace) {
    this.#records = records;
    this.#requests = new Map(records.requests.map((request) => [uuidOf(request), request]));
    this.#grants = new Map(records.grants.map((grant) => [uuidOf(grant), grant]));
    this.#subscriptions = subscriptions;
    this.#pace = pace;
  }

  /**
   * Reads the records of a kind, as they are now.
   *
   * @param kind The full name of the kind.
   * @returns The records.
   */
  read(kind: string): readonly Any[] {
    switch (kind) {
      case OrganizationViewSchema.typeName:
        return packed(OrganizationViewSchema, [this.#records.organization]);
      case ResourceCatalogItemSchema.typeName:
        return packed(ResourceCatalogItemSchema, this.#records.catalog);
      case AccessRequestViewSchema.typeName:
        return packed(AccessRequestViewSchema, this.#requests.values());
      case AccessGrantViewSchema.typeName:
        return packed(AccessGrantViewSchema, this.#grants.values());
      default:
        throw new ConnectError(`The mock keeps no \`${kind}\`.`, Code.Unimplemented);
    }
  }

  /**
   * Takes on a command, and does its work after a pause.
   *
   * @param command The message of the command.
   * @throws ConnectError if the mock knows no such command.
   */
  post(command: Any | undefined): void {
    const submit = AnyPacker.tryUnpack(command, SubmitAccessRequestSchema);
    const extend = AnyPacker.tryUnpack(command, SubmitAccessExtensionRequestSchema);
    const cancel = AnyPacker.tryUnpack(command, CancelAccessRequestSchema);
    if (submit !== undefined) {
      this.#later(this.#pace.step, () => {
        this.#submit(submit);
      });
    } else if (extend !== undefined) {
      this.#later(this.#pace.step, () => {
        this.#extend(extend);
      });
    } else if (cancel !== undefined) {
      this.#later(this.#pace.step, () => {
        this.#cancel(cancel);
      });
    } else {
      throw new ConnectError("The mock knows no such command.", Code.Unimplemented);
    }
  }

  /** Starts the submission of a request for access, unless an earlier one stands in its way. */
  #submit(command: SubmitAccessRequest): void {
    const { id, requester, resource, accessLevel, justification, period } = command;
    if (this.#isBlocked(resource)) {
      this.#subscriptions.sendEvent(RequestAlreadyPendingSchema, { id });
      return;
    }
    this.#start({
      id,
      requester,
      resource,
      snapshot: {
        requester,
        justification,
        kind: { case: "newRequest", value: { resource, accessLevel, period } },
      },
    });
    this.#subscriptions.sendEvent(AccessRequestSubmissionStartedSchema, { id });
  }

  /** Starts the submission of a request to extend a grant, unless an earlier one stands in its way. */
  #extend(command: SubmitAccessExtensionRequest): void {
    const { id, requester, resource, grant, justification, duration } = command;
    if (this.#isBlocked(resource, grant)) {
      this.#subscriptions.sendEvent(RequestAlreadyPendingSchema, { id });
      return;
    }
    const end = this.#grants.get(grant?.uuid ?? "")?.end;
    const proposedEnd = later(end, Number(duration?.seconds ?? 0n));
    this.#start({
      id,
      requester,
      resource,
      snapshot: {
        requester,
        justification,
        kind: { case: "extension", value: { grant, resource, proposedEnd } },
      },
    });
    this.#subscriptions.sendEvent(AccessExtensionRequestSubmissionStartedSchema, {
      id,
      duration,
    });
  }

  /**
   * Checks whether an earlier request keeps another one for the same resource from being sent.
   *
   * An extension of one grant does not stand in the way of an extension of
   * another.
   */
  #isBlocked(resource: ResourceId | undefined, grant?: AccessGrantId): boolean {
    return [...this.#requests.values()].some((earlier) => {
      const { status } = earlier;
      const kind = earlier.snapshot?.kind;
      const extended = kind?.case === "extension" ? kind.value.grant?.uuid : undefined;
      return (
        (status === AccessRequestStatus.PENDING ||
          status === AccessRequestStatus.APPROVAL_STARTED) &&
        earlier.resource?.uuid === resource?.uuid &&
        (grant === undefined || extended === undefined || extended === grant.uuid)
      );
    });
  }

  /** Lists a new request as pending after a pause, and approves it after another. */
  #start(request: MessageInitShape<typeof AccessRequestViewSchema>): void {
    const pending = create(AccessRequestViewSchema, {
      ...request,
      status: AccessRequestStatus.PENDING,
      whenSubmitted: currentTime(),
    });
    this.#later(this.#pace.step, () => {
      this.#putRequest(pending);
      this.#later(this.#pace.decision, () => {
        this.#approve(uuidOf(pending));
      });
    });
  }

  /** Approves a request that still waits, and gives the access it asks for after a pause. */
  #approve(id: string): void {
    const request = this.#requests.get(id);
    if (request?.status !== AccessRequestStatus.PENDING) {
      return;
    }
    const approved = {
      ...request,
      status: AccessRequestStatus.APPROVAL_STARTED,
      decidedBy: this.#managerOf(request.resource),
      whenDecided: currentTime(),
    };
    this.#putRequest(approved);
    this.#later(this.#pace.step, () => {
      this.#grant(approved, approved.whenDecided);
    });
  }

  /** Creates or extends the grant an approved request asks for. */
  #grant(request: AccessRequestView, whenDecided: Timestamp): void {
    const kind = request.snapshot?.kind;
    if (kind?.case === "newRequest") {
      const { resource, accessLevel, period } = kind.value;
      this.#putGrant(
        create(AccessGrantViewSchema, {
          id: { uuid: uuidOf(request) },
          grantee: request.requester,
          resource,
          accessLevel,
          ...grantedPeriod(period, whenDecided),
          whenGranted: whenDecided,
          request: request.id,
        }),
      );
    } else if (kind?.case === "extension") {
      const { grant, proposedEnd } = kind.value;
      const extended = this.#grants.get(grant?.uuid ?? "");
      if (extended !== undefined) {
        this.#putGrant({
          ...extended,
          end: proposedEnd,
          extension: [
            ...extended.extension,
            create(AccessRequestIdSchema, { uuid: uuidOf(request) }),
          ],
          whenExtended: whenDecided,
        });
      }
    }
    this.#putRequest({ ...request, status: AccessRequestStatus.APPROVED });
  }

  /** Finds the manager who decides the requests for a resource. */
  #managerOf(resource: ResourceId | undefined) {
    return this.#records.catalog.find((item) => item.id?.uuid === resource?.uuid)?.policy
      ?.manager[0];
  }

  /** Cancels a request, unless it was decided meanwhile. */
  #cancel({ id }: CancelAccessRequest): void {
    const request = this.#requests.get(id?.uuid ?? "");
    if (request?.status !== AccessRequestStatus.PENDING) {
      this.#subscriptions.sendEvent(RequestAlreadyDecidedSchema, { id });
      return;
    }
    const whenCanceled = currentTime();
    this.#putRequest({ ...request, status: AccessRequestStatus.CANCELED, whenCanceled });
    this.#subscriptions.sendEvent(AccessRequestCanceledSchema, { id, whenCanceled });
  }

  /** Keeps a request as it is now, and sends it to the pages. */
  #putRequest(request: AccessRequestView): void {
    this.#requests.set(uuidOf(request), request);
    this.#subscriptions.sendState(AccessRequestViewSchema, request);
  }

  /** Keeps a grant as it is now, and sends it to the pages. */
  #putGrant(grant: AccessGrantView): void {
    this.#grants.set(uuidOf(grant), grant);
    this.#subscriptions.sendState(AccessGrantViewSchema, grant);
  }

  /** Runs a step of the work once a pause passes. */
  #later(ms: number, work: () => void): void {
    const timer = setTimeout(() => {
      this.#timers.delete(timer);
      work();
    }, ms);
    this.#timers.add(timer);
  }

  /** Stops the work waiting for its pauses to pass. */
  close(): void {
    for (const timer of this.#timers) {
      clearTimeout(timer);
    }
    this.#timers.clear();
  }
}

/** Packs records of a kind. */
function packed<Schema extends MessageSchema>(
  schema: Schema,
  records: Iterable<MessageShape<Schema>>,
): readonly Any[] {
  return Array.from(records, (record) => AnyPacker.pack(schema, record));
}

/** Finds the UUID of a request or a grant. */
function uuidOf(record: AccessRequestView | AccessGrantView): string {
  return record.id?.uuid ?? "";
}

/** Reads the current time. */
function currentTime(): Timestamp {
  return timestampFromDate(new Date());
}

/** Finds the moment some seconds after another. */
function later(moment: Timestamp | undefined, seconds: number): Timestamp {
  const from = moment === undefined ? new Date() : timestampDate(moment);
  return timestampFromDate(new Date(from.getTime() + seconds * 1000));
}

/**
 * Finds the period of the grant an approval gives.
 *
 * Immediate access lasts from the approval. Scheduled access approved late
 * starts at the approval, and still ends at the set time.
 */
function grantedPeriod(
  period: AccessPeriod | undefined,
  approved: Timestamp,
): { readonly start?: Timestamp | undefined; readonly end?: Timestamp | undefined } {
  const kind = period?.kind;
  if (kind?.case === "scheduled") {
    const { start, end } = kind.value;
    return { start: (start?.seconds ?? 0n) < approved.seconds ? approved : start, end };
  }
  return { start: approved, end: later(approved, Number(kind?.value?.seconds ?? 0n)) };
}
