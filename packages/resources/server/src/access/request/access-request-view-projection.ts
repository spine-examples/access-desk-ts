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
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import {
  AccessRequestStatus,
  type AccessRequestSnapshot,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import type { AccessRequestId } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import type {
  AccessExtensionRequestSubmissionFailed,
  AccessExtensionRequestSubmitted,
  AccessRequestApprovalFailed,
  AccessRequestApprovalStarted,
  AccessRequestApproved,
  AccessRequestCanceled,
  AccessRequestDenied,
  AccessRequestSubmissionFailed,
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
  onAccessRequestSubmitted(event: AccessRequestSubmitted): void {
    this.open(AccessRequestStatus.PENDING, event);
  }

  /** Creates the view of a newly submitted extension request, as pending. */
  @Subscribe
  onAccessExtensionRequestSubmitted(event: AccessExtensionRequestSubmitted): void {
    this.open(AccessRequestStatus.PENDING, event);
  }

  /** Creates the view of a first-time request that failed its checks. */
  @Subscribe
  onAccessRequestSubmissionFailed(event: AccessRequestSubmissionFailed): void {
    this.open(AccessRequestStatus.SUBMISSION_FAILED, event);
  }

  /** Creates the view of an extension request that failed its checks. */
  @Subscribe
  onAccessExtensionRequestSubmissionFailed(event: AccessExtensionRequestSubmissionFailed): void {
    this.open(AccessRequestStatus.SUBMISSION_FAILED, event);
  }

  /** Marks the access of the request as being granted, and sets who approved it and when. */
  @Subscribe
  onAccessRequestApprovalStarted(event: AccessRequestApprovalStarted): void {
    this.settle(AccessRequestStatus.APPROVAL_STARTED, event.snapshot, event);
  }

  /** Marks the request as approved. */
  @Subscribe
  onAccessRequestApproved(event: AccessRequestApproved): void {
    this.settle(AccessRequestStatus.APPROVED, event.snapshot);
  }

  /** Marks the request as failed at approval. */
  @Subscribe
  onAccessRequestApprovalFailed(event: AccessRequestApprovalFailed): void {
    this.settle(AccessRequestStatus.APPROVAL_FAILED, event.snapshot);
  }

  /** Marks the request as denied, and sets who denied it and when. */
  @Subscribe
  onAccessRequestDenied(event: AccessRequestDenied): void {
    this.settle(AccessRequestStatus.DENIED, event.snapshot, event);
  }

  /** Marks the request as canceled. */
  @Subscribe
  onAccessRequestCanceled(event: AccessRequestCanceled): void {
    this.settle(AccessRequestStatus.CANCELED, event.snapshot);
    this.update((draft) => {
      draft.whenCanceled = event.whenCanceled;
    });
  }

  private open(status: AccessRequestStatus, { snapshot, whenSubmitted }: Submission): void {
    if (snapshot === undefined) {
      return;
    }
    this.update((draft) => {
      draft.requester = snapshot.requester;
      draft.resource = snapshot.kind.value?.resource;
      draft.snapshot = snapshot;
      draft.status = status;
      draft.whenSubmitted = whenSubmitted;
    });
  }

  private settle(
    status: AccessRequestStatus,
    snapshot: AccessRequestSnapshot | undefined,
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
    });
  }
}

/** The details of a request, and the time its requester submitted it. */
type Submission = Pick<AccessRequestSubmitted, "snapshot" | "whenSubmitted">;

/** Who approved or denied a request, and when. */
type Decision = Pick<AccessRequestDenied, "decidedBy" | "whenDecided">;
