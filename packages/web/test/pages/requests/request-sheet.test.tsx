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

import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { PENDING_REQUEST } from "../../api/mock/given/mock-api.js";
import {
  detailIn,
  followIn,
  openAtMock,
  panel,
  pressIn,
  rowsShown,
  stopMocks,
} from "../../app/given/workspace.js";
import { APPROVED_REQUEST, cancelPending } from "./given/request-sheet.js";

describe("RequestSheet should", () => {
  afterEach(stopMocks);

  it("cancel a pending request once the member confirms it", async () => {
    await openAtMock(`/requests?request=${PENDING_REQUEST}`);
    const details = await panel("Request details");
    expect(detailIn(details, "Status")).toContain("Pending");

    await pressIn(details, "Cancel request");
    await pressIn(await panel("Cancel this request?"), "Cancel request");

    expect(await within(details).findByText("The request is canceled.")).toBeDefined();
    expect(detailIn(details, "Status")).toContain("Canceled");
    expect(within(details).queryByRole("button", { name: "Cancel request" })).toBeNull();
    expect(rowsShown()).toEqual(["Staging cluster"]);
  });

  it("keep a request the member decides not to cancel", async () => {
    await openAtMock(`/requests?request=${PENDING_REQUEST}`);
    const details = await panel("Request details");

    await pressIn(details, "Cancel request");
    await pressIn(await panel("Cancel this request?"), "Keep request");

    expect(screen.queryByRole("dialog", { name: "Cancel this request?" })).toBeNull();
    expect(detailIn(details, "Status")).toContain("Pending");
  });

  it("say that a manager decided on the request before the member canceled it", async () => {
    const { details, rejectAt } = await cancelPending();

    await rejectAt(AccessRequestStatus.APPROVED);

    expect(within(details).getByText(/^A manager has already decided/u)).toBeDefined();
    expect(within(details).queryByRole("button", { name: "Cancel request" })).toBeNull();
  });

  it("say that the request is canceled when the member had canceled it already", async () => {
    const { details, rejectAt } = await cancelPending();

    await rejectAt(AccessRequestStatus.CANCELED);

    expect(within(details).getByText("The request is canceled.")).toBeDefined();
  });

  it("name who approved a request, and lead to the access it gave", async () => {
    await openAtMock(`/requests/history?request=${APPROVED_REQUEST}`);
    const details = await panel("Request details");
    expect(detailIn(details, "Verdict")).toBe("Approved");
    expect(detailIn(details, "Decided by")).toBe("richard.roe@acme.example");

    await followIn(details, /^Write/u);

    expect(await panel("Access details")).toBeDefined();
  });
});
