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
import { timestampDate, timestampFromDate } from "@bufbuild/protobuf/wkt";
import { describe, expect, it } from "vitest";
import { PersonIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessGrantIdSchema } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Requests } from "../../src/domain/requests.js";
import { Moments } from "../../src/domain/time.js";
import { grant } from "./given/grants.js";
import { NOW } from "./given/now.js";
import { at, extensionUntil, requestFromApproval } from "./given/requests.js";

describe("Requests should", () => {
  it("find the latest change of a request among its submission, decision, and cancellation", () => {
    const asked = { ...requestFromApproval(3_600), whenSubmitted: at("2026-12-11T09:00:00Z") };

    expect(Requests.updated(asked)).toEqual(at("2026-12-11T09:00:00Z"));
    expect(Requests.updated({ ...asked, whenDecided: at("2026-12-11T11:00:00Z") })).toEqual(
      at("2026-12-11T11:00:00Z"),
    );
    expect(Requests.updated({ ...asked, whenCanceled: at("2026-12-11T10:00:00Z") })).toEqual(
      at("2026-12-11T10:00:00Z"),
    );
  });

  it("sort requests from the one that changed last", () => {
    const early = { ...requestFromApproval(3_600), whenSubmitted: at("2026-12-11T09:00:00Z") };
    const late = { ...requestFromApproval(3_600), whenSubmitted: at("2026-12-11T10:00:00Z") };
    const decided = { ...early, whenDecided: at("2026-12-11T11:00:00Z") };

    expect(Requests.latestFirst([early, decided, late])).toEqual([decided, late, early]);
  });

  it("find the end an extension asks for, and none for new access", () => {
    expect(Requests.proposedEnd(extensionUntil("2026-12-11T17:40:00Z"))).toEqual(
      new Date("2026-12-11T17:40:00Z"),
    );
    expect(Requests.proposedEnd(requestFromApproval(3_600))).toBeUndefined();
  });

  it("find the grant an extension extends, and none for new access", () => {
    expect(Requests.extendedGrant(extensionUntil("2026-12-11T17:40:00Z"))).toBe("grant-1");
    expect(Requests.extendedGrant(requestFromApproval(3_600))).toBeUndefined();
  });

  it("say what time a request asks for and where it stands", () => {
    expect(Requests.summary(requestFromApproval(7_200), NOW)).toBe(
      "Requested for 2 hours from the approval. Awaits a manager's decision.",
    );
  });

  it("count a request open while it waits for a check or a decision, and finished after", () => {
    const open = [
      AccessRequestStatus.SUBMISSION_STARTED,
      AccessRequestStatus.PENDING,
      AccessRequestStatus.APPROVAL_STARTED,
    ];
    const finished = [
      AccessRequestStatus.SUBMISSION_FAILED,
      AccessRequestStatus.APPROVED,
      AccessRequestStatus.APPROVAL_FAILED,
      AccessRequestStatus.DENIED,
      AccessRequestStatus.CANCELED,
    ];

    expect(open.map((status) => Requests.isOpen(status))).toEqual(open.map(() => true));
    expect(finished.map((status) => Requests.isOpen(status))).toEqual(finished.map(() => false));
  });

  it("find any pending request for a resource in the way of new access to it", () => {
    const denied = requestFromApproval(3600, AccessRequestStatus.DENIED);
    const extension = extensionUntil("2026-12-20T10:00:00Z");

    expect(Requests.blocking([denied])).toBeUndefined();
    expect(Requests.blocking([denied, extension])).toBe(extension);
  });

  it("find an approved request in the way until its access is granted", () => {
    const granting = requestFromApproval(3600, AccessRequestStatus.APPROVAL_STARTED);
    const approved = requestFromApproval(3600, AccessRequestStatus.APPROVED);

    expect(Requests.blocking([granting])).toBe(granting);
    expect(Requests.blocking([approved])).toBeUndefined();
  });

  it("find the extension of the same grant, or a request for new access, in the way of an extension", () => {
    const extended = grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z");
    const request = requestFromApproval(3600);
    const extension = extensionUntil("2026-12-20T10:00:00Z");

    expect(Requests.blocking([request, extension], extended)).toBe(extension);
    expect(Requests.blocking([request], extended)).toBe(request);
  });

  it("find no extension of another grant in the way of an extension", () => {
    const other = { ...grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z") };
    const extension = extensionUntil("2026-12-20T10:00:00Z");

    expect(
      Requests.blocking([extension], {
        ...other,
        id: create(AccessGrantIdSchema, { uuid: "grant-2" }),
      }),
    ).toBeUndefined();
  });

  it("name each status as the domain does, and draw a decision apart from what waits", () => {
    expect(Requests.label(AccessRequestStatus.PENDING)).toBe("Pending");
    expect(Requests.label(AccessRequestStatus.SUBMISSION_STARTED)).toBe("Checking");
    expect(Requests.label(AccessRequestStatus.APPROVAL_FAILED)).toBe("Not granted");
    expect(Requests.phase(AccessRequestStatus.PENDING)).toBe("awaiting");
    expect(Requests.phase(AccessRequestStatus.APPROVED)).toBe("approved");
    expect(Requests.phase(AccessRequestStatus.DENIED)).toBe("denied");
    expect(Requests.phase(AccessRequestStatus.APPROVAL_STARTED)).toBe("underWay");
    expect(Requests.phase(AccessRequestStatus.CANCELED)).toBe("closed");
  });

  it("name the period and the access level of a first-time request", () => {
    const request = requestFromApproval(3 * 86_400);

    expect(Requests.timeOf(request, NOW)).toBe("3 days");
    expect(Requests.levelOf(request)).toBe("Read");
    expect(Requests.isExtension(request)).toBe(false);
  });

  it("name the proposed end of an extension request, and no access level", () => {
    const request = extensionUntil("2027-03-31T09:00:00Z");

    expect(Requests.timeOf(request, NOW)).toMatch(/^Until 31 Mar 2027, /u);
    expect(Requests.timeOf(extensionUntil("2026-12-11T15:50:00Z"), NOW)).toMatch(/^Until today, /u);
    expect(Requests.levelOf(request)).toBeUndefined();
    expect(Requests.isExtension(request)).toBe(true);
  });

  it("name no end of an extension request that failed its checks", () => {
    const failed = create(AccessRequestViewSchema, {
      status: AccessRequestStatus.SUBMISSION_FAILED,
      snapshot: { kind: { case: "extension", value: { grant: { uuid: "grant-1" } } } },
    });

    expect(Requests.timeOf(failed, NOW)).toBe("No new end");
  });

  it("say who decided a request and when, and nothing of the managers while it waits", () => {
    const people = new Map([["manager-1", "Jane Roe"]]);
    const decided = timestampFromDate(new Date("2026-12-10T11:30:00Z"));
    const approved = {
      ...requestFromApproval(3_600, AccessRequestStatus.APPROVED),
      decidedBy: create(PersonIdSchema, { uuid: "manager-1" }),
      whenDecided: decided,
    };

    expect(Requests.standing(approved, people, NOW)).toBe(
      `Approved by Jane Roe, ${Moments.inSentence(timestampDate(decided), NOW)}.`,
    );
    expect(Requests.decidedBy(approved, people)).toBe("Jane Roe");
    expect(Requests.standing(requestFromApproval(3_600), people, NOW)).toBe(
      "Awaits a manager's decision.",
    );
    expect(
      Requests.standing(requestFromApproval(3_600, AccessRequestStatus.CANCELED), people, NOW),
    ).toBe("Canceled before a manager decided.");
  });
});
