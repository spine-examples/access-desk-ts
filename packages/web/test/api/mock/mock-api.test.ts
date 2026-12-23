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

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AccessExtensionRequestSubmissionStartedSchema,
  AccessRequestCanceledSchema,
  AccessRequestSubmissionStartedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import {
  RequestAlreadyDecidedSchema,
  RequestAlreadyPendingSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { AccessCommands } from "../../../src/api/commands/access-commands.js";
import {
  ANALYTICS_WAREHOUSE,
  RICHARD_ROE,
  DESIGN_LIBRARY,
  JOHN_DOE,
  ORGANIZATION,
  PENDING_REQUEST,
  QUICK_DECISIONS,
  SOURCE_REPOSITORIES,
  SOURCE_REPOSITORIES_GRANT,
  STAGING_CLUSTER,
  STAGING_CLUSTER_GRANT,
  ask,
  cancellation,
  catalogOf,
  closeVisits,
  extension,
  firstChangeOfRequests,
  grantOf,
  outcomeOf,
  requestOf,
  scheduledSubmission,
  signIn,
  submission,
  timeOf,
  visitMock,
} from "./given/mock-api.js";

/** The length of a day, in milliseconds. */
const DAY = 86_400_000;

describe("MockApi should", () => {
  afterEach(closeVisits);

  it("sign John Doe in, and answer who the session stands for", async () => {
    const { offered, session } = await signIn(visitMock().api);
    expect(offered).toEqual(["John Doe"]);
    expect(session).toMatchObject({
      person: { id: JOHN_DOE, name: "John Doe" },
      organization: { id: ORGANIZATION, role: "member" },
    });
  });

  it("answer that nobody is signed in to a token of no session", async () => {
    const answer = await ask(visitMock().api, "/auth/session", "mock-session.somebody");
    expect(answer.status).toBe(401);
  });

  it("read the resources of the organization", async () => {
    const catalog = await catalogOf(visitMock());
    expect(catalog).toHaveLength(8);
    expect(catalog.map((item) => item.name)).toContain("Payroll records");
  });

  it("move the moments of the records on to the day of the visit", async () => {
    const grant = await grantOf(visitMock(), SOURCE_REPOSITORIES_GRANT);
    const sinceStart = Date.now() - timeOf(grant?.start);
    expect(sinceStart / DAY).toBeCloseTo(20, 2);
    expect((timeOf(grant?.end) - timeOf(grant?.start)) / DAY).toBe(60);
  });

  it("start the submission of a request, and make the request pending", async () => {
    const visit = visitMock();
    const request = submission(DESIGN_LIBRARY, "Editor", 2, 30);
    const outcome = await outcomeOf(visit, AccessCommands.submit, request);
    expect(outcome.$typeName).toBe(AccessRequestSubmissionStartedSchema.typeName);
    await vi.waitFor(async () => {
      expect((await requestOf(visit, request.id?.uuid))?.status).toBe(AccessRequestStatus.PENDING);
    });
  });

  it("reject a request while another one for the resource waits for a decision", async () => {
    const outcome = await outcomeOf(
      visitMock(),
      AccessCommands.submit,
      submission(ANALYTICS_WAREHOUSE, "Viewer", 1, 7),
    );
    expect(outcome.$typeName).toBe(RequestAlreadyPendingSchema.typeName);
  });

  it("reject an extension while another request for the grant or its resource waits for a decision", async () => {
    const visit = visitMock();
    const waiting = await outcomeOf(
      visit,
      AccessCommands.extend,
      extension(STAGING_CLUSTER_GRANT, STAGING_CLUSTER, 1),
    );
    expect(waiting.$typeName).toBe(RequestAlreadyPendingSchema.typeName);

    const stronger = submission(SOURCE_REPOSITORIES, "Maintain", 3, 7);
    await outcomeOf(visit, AccessCommands.submit, stronger);
    await vi.waitFor(async () => {
      expect(await requestOf(visit, stronger.id?.uuid)).toBeDefined();
    });
    const beside = await outcomeOf(
      visit,
      AccessCommands.extend,
      extension(SOURCE_REPOSITORIES_GRANT, SOURCE_REPOSITORIES, 7),
    );
    expect(beside.$typeName).toBe(RequestAlreadyPendingSchema.typeName);
  });

  it("cancel a pending request, and reject canceling it again", async () => {
    const visit = visitMock();
    const canceled = await outcomeOf(visit, AccessCommands.cancel, cancellation(PENDING_REQUEST));
    expect(canceled.$typeName).toBe(AccessRequestCanceledSchema.typeName);
    expect((await requestOf(visit, PENDING_REQUEST))?.status).toBe(AccessRequestStatus.CANCELED);
    const again = await outcomeOf(visit, AccessCommands.cancel, cancellation(PENDING_REQUEST));
    expect(again.$typeName).toBe(RequestAlreadyDecidedSchema.typeName);
  });

  it("bring a new request to a subscription once it is pending", async () => {
    const visit = visitMock();
    const request = submission(DESIGN_LIBRARY, "Viewer", 1, 30);
    const change = await firstChangeOfRequests(visit, () =>
      outcomeOf(visit, AccessCommands.submit, request),
    );
    expect(change.id?.uuid).toBe(request.id?.uuid);
    expect(change.status).toBe(AccessRequestStatus.PENDING);
  });

  it("let a manager approve a pending request after a pause, and grant the access", async () => {
    const visit = visitMock(QUICK_DECISIONS);
    const request = submission(DESIGN_LIBRARY, "Editor", 2, 30);
    await outcomeOf(visit, AccessCommands.submit, request);
    await vi.waitFor(async () => {
      const approved = await requestOf(visit, request.id?.uuid);
      expect(approved?.status).toBe(AccessRequestStatus.APPROVED);
      expect(approved?.decidedBy?.uuid).toBe(RICHARD_ROE);
    });
    const grant = await grantOf(visit, request.id?.uuid);
    expect(grant?.accessLevel?.name).toBe("Editor");
    expect(timeOf(grant?.end) - timeOf(grant?.start)).toBe(30 * DAY);
  });

  it("grant scheduled access from its start, or from an approval that comes later", async () => {
    const visit = visitMock(QUICK_DECISIONS);
    const now = Date.now();
    const end = new Date(now + 3 * DAY);
    const ahead = scheduledSubmission(new Date(now + DAY), end);
    const late = scheduledSubmission(new Date(now - DAY), end);
    await outcomeOf(visit, AccessCommands.submit, ahead);
    await vi.waitFor(async () => {
      expect(timeOf((await grantOf(visit, ahead.id?.uuid))?.start)).toBe(now + DAY);
    });

    await outcomeOf(visit, AccessCommands.submit, late);
    await vi.waitFor(async () => {
      const grant = await grantOf(visit, late.id?.uuid);
      expect(timeOf(grant?.start)).toBeGreaterThanOrEqual(now);
      expect(timeOf(grant?.end)).toBe(end.getTime());
    });
  });

  it("extend a grant once a manager approves the extension", async () => {
    const visit = visitMock(QUICK_DECISIONS);
    const before = await grantOf(visit, SOURCE_REPOSITORIES_GRANT);
    const request = extension(SOURCE_REPOSITORIES_GRANT, SOURCE_REPOSITORIES, 7);
    const outcome = await outcomeOf(visit, AccessCommands.extend, request);
    expect(outcome.$typeName).toBe(AccessExtensionRequestSubmissionStartedSchema.typeName);
    await vi.waitFor(async () => {
      const after = await grantOf(visit, SOURCE_REPOSITORIES_GRANT);
      expect(after?.extension.map((id) => id.uuid)).toEqual([request.id?.uuid]);
      expect(timeOf(after?.end) - timeOf(before?.end)).toBe(7 * DAY);
    });
  });
});
