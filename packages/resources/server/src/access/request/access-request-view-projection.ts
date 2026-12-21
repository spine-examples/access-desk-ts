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

import type { Timestamp } from "@bufbuild/protobuf/wkt";
import type { EventContext } from "@spine-event-engine/proto";
import { Projection, Subscribe } from "@spine-event-engine/server";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import {
  AccessRequestStatus,
  type AccessRequestSnapshot,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import type { AccessRequestId } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import type {
  AccessExtensionRequestSubmitted,
  AccessRequestApprovalFailed,
  AccessRequestApprovalStarted,
  AccessRequestApproved,
  AccessRequestCanceled,
  AccessRequestDenied,
  AccessRequestSubmitted,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";

/**
 * An access request as its requester follows it, showing the request and its
 * status from submission to a terminal decision.
 */
export class AccessRequestViewProjection extends Projection<
  AccessRequestId,
  typeof AccessRequestViewSchema
> {
  /** Creates the view of a newly submitted first-time request, as pending. */
  @Subscribe
  onAccessRequestSubmitted(event: AccessRequestSubmitted, context: EventContext): void {
    this.seedPending(event.snapshot, event.whenSubmitted, context);
  }

  /** Creates the view of a newly submitted extension request, as pending. */
  @Subscribe
  onAccessExtensionRequestSubmitted(
    event: AccessExtensionRequestSubmitted,
    context: EventContext,
  ): void {
    this.seedPending(event.snapshot, event.whenSubmitted, context);
  }

  /** Sets who approved the request and when, while its access is being granted. */
  @Subscribe
  onAccessRequestApprovalStarted(event: AccessRequestApprovalStarted, context: EventContext): void {
    this.update((draft) => {
      draft.decidedBy = event.decidedBy;
      draft.whenDecided = event.whenDecided;
      draft.whenUpdated = context.timestamp;
    });
  }

  /** Marks the request as approved. */
  @Subscribe
  onAccessRequestApproved(event: AccessRequestApproved, context: EventContext): void {
    this.settle(AccessRequestStatus.APPROVED, event.snapshot, context);
  }

  /** Marks the request as failed at approval. */
  @Subscribe
  onAccessRequestApprovalFailed(event: AccessRequestApprovalFailed, context: EventContext): void {
    this.settle(AccessRequestStatus.APPROVAL_FAILED, event.snapshot, context);
  }

  /** Marks the request as denied, and sets who denied it and when. */
  @Subscribe
  onAccessRequestDenied(event: AccessRequestDenied, context: EventContext): void {
    this.settle(AccessRequestStatus.DENIED, event.snapshot, context, event);
  }

  /** Marks the request as canceled. */
  @Subscribe
  onAccessRequestCanceled(event: AccessRequestCanceled, context: EventContext): void {
    this.settle(AccessRequestStatus.CANCELED, event.snapshot, context);
    this.update((draft) => {
      draft.whenCanceled = event.whenCanceled;
    });
  }

  private seedPending(
    snapshot: AccessRequestSnapshot | undefined,
    whenSubmitted: Timestamp | undefined,
    context: EventContext,
  ): void {
    if (snapshot === undefined) {
      return;
    }
    this.update((draft) => {
      draft.requester = snapshot.requester;
      draft.resource = snapshot.kind.value?.resource;
      draft.snapshot = snapshot;
      draft.status = AccessRequestStatus.PENDING;
      draft.whenSubmitted = whenSubmitted;
      draft.whenUpdated = context.timestamp;
    });
  }

  private settle(
    status: AccessRequestStatus,
    snapshot: AccessRequestSnapshot | undefined,
    context: EventContext,
    decision?: Decision,
  ): void {
    this.update((draft) => {
      if (snapshot !== undefined) {
        draft.snapshot = snapshot;
      }
      draft.status = status;
      if (decision !== undefined) {
        draft.decidedBy = decision.decidedBy;
        draft.whenDecided = decision.whenDecided;
      }
      draft.whenUpdated = context.timestamp;
    });
  }
}

/** Who approved or denied a request, and when. */
type Decision = Pick<AccessRequestDenied, "decidedBy" | "whenDecided">;
