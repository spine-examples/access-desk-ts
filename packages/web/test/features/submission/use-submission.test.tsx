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
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { settle } from "../../given/scripted-server.js";
import {
  connectLists,
  leavePanels,
  listRequest,
  panelOfNewAccess,
  panelOnServer,
  passListingTime,
  startSubmission,
  stopLists,
  waitForStep,
} from "./given/use-submission.js";

describe("useSubmission should", () => {
  afterEach(async () => {
    vi.useRealTimers();
    await leavePanels();
  });

  it("lead from the details to the form and back, with the form kept as filled in", async () => {
    const { panel, open, answer } = await panelOfNewAccess();
    expect(panel.result.current.step.kind).toBe("details");

    await open();
    await answer("Draw the new icons.");
    await settle(panel.result.current.closeForm);
    expect(panel.result.current.step.kind).toBe("details");

    await open();
    expect(panel.result.current.justification.value).toBe("Draw the new icons.");
  });

  it("submit a request, and give way to it once it awaits a manager", async () => {
    const { panel, course, open, submit } = await panelOfNewAccess();
    await open();

    await submit();
    await waitForStep(panel, "submitted");

    expect(course).toEqual(["details", "form", "form, busy", "submitted"]);
    expect(panel.result.current.step).toMatchObject({
      kind: "submitted",
      request: { status: AccessRequestStatus.PENDING },
    });
  });

  it("stay at the form when the server's check of the request fails", async () => {
    const { server, panel, open, submit } = await panelOnServer();
    await open();
    await submit();
    await connectLists(server);
    await startSubmission(server);

    await listRequest(server, AccessRequestStatus.SUBMISSION_FAILED);

    expect(panel.result.current.step.kind).toBe("form");
    expect(panel.result.current.sent?.status).toBe(AccessRequestStatus.SUBMISSION_FAILED);
  });

  it("start the live updates again once they stopped, and give way to the request they bring", async () => {
    const { server, panel, open, submit } = await panelOnServer();
    await connectLists(server);
    await stopLists(server);
    await open();
    await submit();
    expect(server.subscriptions).toHaveLength(1);

    await startSubmission(server);
    expect(server.subscriptions).toHaveLength(2);
    expect(panel.result.current.busy).toBe(true);
    await connectLists(server);
    await listRequest(server, AccessRequestStatus.PENDING);

    expect(panel.result.current.step.kind).toBe("submitted");
    expect(panel.result.current.busy).toBe(false);
  });

  it("read the requests again after a failed first read, and give way to the request they bring", async () => {
    const { server, panel, open, submit } = await panelOnServer();
    await connectLists(server, "failure");
    await open();
    await submit();
    expect(server.subscriptions).toHaveLength(1);

    await startSubmission(server);
    expect(server.subscriptions).toHaveLength(2);
    await connectLists(server);
    await listRequest(server, AccessRequestStatus.PENDING);

    expect(panel.result.current.step.kind).toBe("submitted");
    expect(panel.result.current.busy).toBe(false);
  });

  it("stop waiting for a request that is not listed in time, and give way to it later", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { server, panel, open, submit } = await panelOnServer();
    await connectLists(server);
    await stopLists(server);
    await open();
    await submit();
    await startSubmission(server);
    await stopLists(server);
    expect(panel.result.current).toMatchObject({ busy: true, overdue: false });

    await passListingTime();

    expect(panel.result.current).toMatchObject({ busy: false, overdue: true });
    expect(server.subscriptions).toHaveLength(2);
    await listRequest(server, AccessRequestStatus.PENDING);
    expect(panel.result.current).toMatchObject({ overdue: false, step: { kind: "submitted" } });
  });

  it("forget that a sending failed once the member changes the form", async () => {
    const { server, panel, open, answer, submit } = await panelOnServer();
    await open();
    await answer("Draw the new icons.");
    await submit();
    expect(panel.result.current.busy).toBe(true);

    await settle(() => server.postings[0]?.refuse());
    expect(panel.result.current.sending.status).toBe("failed");
    expect(panel.result.current.busy).toBe(false);

    await answer("Draw the new icons of the menu.");
    expect(panel.result.current.sending.status).toBe("idle");
  });

  it("forget the request and the form once the member starts again", async () => {
    const { panel, open, answer, submit } = await panelOfNewAccess();
    await open();
    await answer("Draw the new icons.");
    await submit();
    await waitForStep(panel, "submitted");

    await settle(panel.result.current.restart);

    expect(panel.result.current.step.kind).toBe("details");
    expect(panel.result.current.sent).toBeUndefined();
    expect(panel.result.current.justification.value).toBe("");
    expect(panel.result.current.justification.error).toBeUndefined();
  });
});
