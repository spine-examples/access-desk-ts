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

import { timestampDate, type Timestamp } from "@bufbuild/protobuf/wkt";
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Durations, Moments, Timestamps } from "./time.js";

/**
 * The part of its course a request is in.
 *
 * `underWay` is being checked or granted, `awaiting` waits for a manager's
 * decision, `approved` was approved and granted, `denied` was denied, and
 * `closed` ended without access and without a decision against it.
 */
export type RequestPhase = "underWay" | "awaiting" | "approved" | "denied" | "closed";

/** Each status of a request, in the words the pages use for it. */
const STATUSES: Readonly<
  Record<
    AccessRequestStatus,
    {
      readonly label: string;
      readonly meaning: string;
      readonly phase: RequestPhase;
    }
  >
> = {
  [AccessRequestStatus.ARS_UNSPECIFIED]: {
    label: "Unknown",
    meaning: "The status is unknown.",
    phase: "closed",
  },
  [AccessRequestStatus.SUBMISSION_STARTED]: {
    label: "Checking",
    meaning: "Sent, and being checked before it goes to a manager.",
    phase: "underWay",
  },
  [AccessRequestStatus.SUBMISSION_FAILED]: {
    label: "Not submitted",
    meaning: "It did not pass the checks, so no manager got it.",
    phase: "closed",
  },
  [AccessRequestStatus.PENDING]: {
    label: "Pending",
    meaning: "Awaits a manager's decision.",
    phase: "awaiting",
  },
  [AccessRequestStatus.APPROVAL_STARTED]: {
    label: "Granting",
    meaning: "A manager approved it, and the access is being granted.",
    phase: "underWay",
  },
  [AccessRequestStatus.APPROVED]: {
    label: "Approved",
    meaning: "A manager approved it, and the access was granted.",
    phase: "approved",
  },
  [AccessRequestStatus.APPROVAL_FAILED]: {
    label: "Not granted",
    meaning: "A manager approved it, but the access could not be granted.",
    phase: "closed",
  },
  [AccessRequestStatus.DENIED]: {
    label: "Denied",
    meaning: "A manager denied it.",
    phase: "denied",
  },
  [AccessRequestStatus.CANCELED]: {
    label: "Canceled",
    meaning: "Canceled before a manager decided.",
    phase: "closed",
  },
};

/** The requests a person made for access, as the pages show them. */
export const Requests = {
  /** Names the status of a request. */
  label(status: AccessRequestStatus): string {
    return STATUSES[status].label;
  },

  /** Explains the status of a request in a sentence. */
  meaning(status: AccessRequestStatus): string {
    return STATUSES[status].meaning;
  },

  /** Finds the part of its course a request of a status is in. */
  phase(status: AccessRequestStatus): RequestPhase {
    return STATUSES[status].phase;
  },

  /** Checks whether a request still waits for a check or a decision. */
  isOpen(status: AccessRequestStatus): boolean {
    const { phase } = STATUSES[status];
    return phase === "underWay" || phase === "awaiting";
  },

  /** Checks whether a request is an extension request for a grant, not a request for new access. */
  isExtension(request: AccessRequestView): boolean {
    return request.snapshot?.kind.case === "extension";
  },

  /** Finds the ID of the grant an extension request extends, or nothing for a request of new access. */
  extendedGrant(request: AccessRequestView): string | undefined {
    const kind = request.snapshot?.kind;
    return kind?.case === "extension" ? kind.value.grant?.uuid : undefined;
  },

  /**
   * Finds the pending request that keeps a member from sending another one for a resource.
   *
   * New access is not requested while any request for the resource awaits a
   * decision. A grant is not extended while another extension of it, or a
   * request for new access to the resource, awaits one. An approved request
   * stands in the way as well until its access is granted.
   *
   * @param requests the member's requests for the resource
   * @param grant the grant to extend, or nothing for new access
   * @returns the pending request, or nothing when none stands in the way
   */
  blocking(
    requests: readonly AccessRequestView[],
    grant?: AccessGrantView,
  ): AccessRequestView | undefined {
    const pending = requests.filter(
      ({ status }) =>
        status === AccessRequestStatus.PENDING || status === AccessRequestStatus.APPROVAL_STARTED,
    );
    if (grant === undefined) {
      return pending[0];
    }
    return (
      pending.find(
        (request) =>
          Requests.isExtension(request) && Requests.extendedGrant(request) === grant.id?.uuid,
      ) ?? pending.find((request) => !Requests.isExtension(request))
    );
  },

  /**
   * Names the manager who approved or denied a request, or nothing while no manager decided it.
   *
   * @param request the request
   * @param people the names of the people, by their identifiers
   * @returns the name of the manager, or `A manager` when the name is unknown
   */
  decidedBy(request: AccessRequestView, people: ReadonlyMap<string, string>): string | undefined {
    const manager = request.decidedBy?.uuid;
    return manager === undefined || manager === ""
      ? undefined
      : (people.get(manager) ?? "A manager");
  },

  /**
   * Says where a request stands in a sentence: who decided it and when, or why it ended.
   *
   * A request that failed its checks names what the server checks, as the
   * failure carries no cause of its own.
   *
   * @param request the request
   * @param people the names of the people, by their identifiers
   * @param now the current moment
   * @returns the sentence, such as `Approved by Jane Roe, 28 Nov, 14:47.`
   */
  standing(request: AccessRequestView, people: ReadonlyMap<string, string>, now: Date): string {
    const extension = Requests.isExtension(request);
    const decider = Requests.decidedBy(request, people);
    const by = decider ?? "a manager";
    const when =
      request.whenDecided === undefined
        ? ""
        : `, ${Moments.inSentence(timestampDate(request.whenDecided), now)}`;
    switch (request.status) {
      case AccessRequestStatus.SUBMISSION_FAILED:
        return extension
          ? "This access has ended, or the added time overlaps other access or is too long."
          : "You already have this access for part of this time, or the period is too long.";
      case AccessRequestStatus.APPROVAL_STARTED:
        return `${decider ?? "A manager"} approved it, and the access is being granted.`;
      case AccessRequestStatus.APPROVED:
        return `Approved by ${by}${when}.`;
      case AccessRequestStatus.APPROVAL_FAILED:
        return extension
          ? "The access ended before the extension could be added."
          : "The access could not be granted.";
      case AccessRequestStatus.DENIED:
        return `Denied by ${by}${when}.`;
      default:
        return Requests.meaning(request.status);
    }
  },

  /** Names the access level a first-time request asks for, or nothing for an extension. */
  levelOf(request: AccessRequestView): string | undefined {
    const kind = request.snapshot?.kind;
    return kind?.case === "newRequest" ? kind.value.accessLevel?.name : undefined;
  },

  /**
   * Names the time a request asks for.
   *
   * Time from the approval is named by its length, such as `30 days`, and set
   * time by its start and end. An extension is named by the new end, which it
   * does not get when it fails its checks.
   */
  timeOf(request: AccessRequestView, now: Date): string {
    const kind = request.snapshot?.kind;
    if (kind?.case === "extension") {
      const end = kind.value.proposedEnd;
      return end === undefined
        ? "No new end"
        : `Until ${Moments.inSentence(timestampDate(end), now)}`;
    }
    const period = kind?.case === "newRequest" ? kind.value.period?.kind : undefined;
    if (period?.case === "immediateDuration") {
      return Durations.label(period.value.seconds);
    }
    if (
      period?.case === "scheduled" &&
      period.value.start !== undefined &&
      period.value.end !== undefined
    ) {
      return Moments.period(
        timestampDate(period.value.start),
        timestampDate(period.value.end),
        now,
      );
    }
    return "";
  },

  /** Finds the end an extension asks for, or none for a request of new access. */
  proposedEnd(request: AccessRequestView): Date | undefined {
    const kind = request.snapshot?.kind;
    return kind?.case === "extension" && kind.value.proposedEnd !== undefined
      ? timestampDate(kind.value.proposedEnd)
      : undefined;
  },

  /** Describes in a sentence the time a request asks for, such as `Requested for 2 hours from the approval.` */
  askedFor(request: AccessRequestView, now: Date): string {
    const kind = request.snapshot?.kind;
    if (kind?.case === "extension") {
      return kind.value.proposedEnd === undefined
        ? "Extension requested."
        : `Extension requested until ${Moments.inSentence(timestampDate(kind.value.proposedEnd), now)}.`;
    }
    const period = kind?.case === "newRequest" ? kind.value.period?.kind : undefined;
    if (period?.case === "immediateDuration") {
      return `Requested for ${Durations.label(period.value.seconds)} from the approval.`;
    }
    if (
      period?.case === "scheduled" &&
      period.value.start !== undefined &&
      period.value.end !== undefined
    ) {
      return `Requested from ${Moments.inSentence(timestampDate(period.value.start), now)} until ${Moments.inSentence(timestampDate(period.value.end), now)}.`;
    }
    return "Requested.";
  },

  /** Says what time a request asks for and where it stands, in two sentences. */
  summary(request: AccessRequestView, now: Date): string {
    return `${Requests.askedFor(request, now)} ${Requests.meaning(request.status)}`;
  },

  /** Finds the latest moment a request changed: its submission, its decision, or its cancellation. */
  updated(request: AccessRequestView): Timestamp | undefined {
    return Timestamps.latest(request.whenSubmitted, request.whenDecided, request.whenCanceled);
  },

  /** Sorts requests from the one that changed last. */
  latestFirst(requests: readonly AccessRequestView[]): readonly AccessRequestView[] {
    return requests.toSorted(
      (left, right) =>
        Timestamps.secondsOf(Requests.updated(right)) -
        Timestamps.secondsOf(Requests.updated(left)),
    );
  },
};
