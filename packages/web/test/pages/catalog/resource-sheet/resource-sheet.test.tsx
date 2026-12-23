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

import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ANALYTICS_WAREHOUSE,
  DESIGN_LIBRARY,
  PAYROLL_RECORDS,
  PENDING_REQUEST,
  QUICK_DECISIONS,
  SOURCE_REPOSITORIES,
} from "../../../api/mock/given/mock-api.js";
import {
  detailIn,
  fillIn,
  followIn,
  openAtMock,
  panel,
  pressIn,
  stopMocks,
} from "../../../app/given/workspace.js";
import { settle } from "../../../given/scripted-server.js";
import { openForm, pickLevel, submitButton, submitToServer } from "./given/resource-sheet.js";

describe("ResourceSheet should", () => {
  afterEach(() => {
    vi.useRealTimers();
    stopMocks();
  });

  it("submit a request, and show it once it awaits a manager", async () => {
    await openAtMock(`/catalog?resource=${DESIGN_LIBRARY}`);
    const form = await openForm();
    expect(submitButton(form).disabled).toBe(true);

    await pickLevel(form, "Editor");
    await pressIn(form, "1 week");
    await fillIn(form, /Justification/u, "  Draw the icons of the menu.  ");
    await pressIn(form, "Submit request");

    await within(form).findByRole("heading", { name: "Request submitted" });
    expect(detailIn(form, "Access level")).toBe("Editor");
    expect(detailIn(form, "Justification")).toBe("Draw the icons of the menu.");

    await followIn(form, "Open request");
    expect(await panel("Request details")).toBeDefined();
    expect(screen.getByRole("heading", { level: 1, name: "My requests" })).toBeDefined();
  });

  it("follow the submitted request until a manager approves it", async () => {
    await openAtMock(`/catalog?resource=${DESIGN_LIBRARY}`, QUICK_DECISIONS);
    const form = await openForm();
    await pickLevel(form, "Editor");
    await pressIn(form, "1 week");
    await fillIn(form, /Justification/u, "Draw the icons of the menu.");

    await pressIn(form, "Submit request");
    await within(form).findByRole("heading", { name: "Request submitted" });
    await pressIn(form, "Back to details");

    await waitFor(() => {
      expect(within(form).getAllByText("Editor").length).toBeGreaterThan(0);
      expect(within(form).getByText("Active")).toBeDefined();
    });
  });

  it("offer no form while a request for the resource waits for a manager, and lead to it", async () => {
    const router = await openAtMock(`/catalog?resource=${ANALYTICS_WAREHOUSE}`);
    const details = await panel("Resource details");
    expect(within(details).queryByRole("button", { name: "Request access" })).toBeNull();

    await followIn(details, "Open it");

    expect(await panel("Request details")).toBeDefined();
    expect(router.state.location.search).toBe(`?request=${PENDING_REQUEST}`);
  });

  it("lead to the request sent from elsewhere that a new one was rejected for", async () => {
    const { form, reject } = await submitToServer();

    await reject();

    expect(within(form).getByText(/^You already have a request for/u)).toBeDefined();
    await followIn(form, "Open it");
    expect(await panel("Request details")).toBeDefined();
  });

  it("lead to My requests once a sent request does not show in time", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { form, startUnlisted } = await submitToServer();

    await startUnlisted();

    expect(within(form).getByText(/^Your request was sent, but/u)).toBeDefined();
    expect(within(form).getByRole("link", { name: "My requests" })).toBeDefined();
    expect(submitButton(form).disabled).toBe(false);
  });

  it("tell at once that the member already holds the access", async () => {
    await openAtMock(`/catalog?resource=${SOURCE_REPOSITORIES}`);
    const form = await openForm();

    await pickLevel(form, "Write");

    expect(submitButton(form).disabled).toBe(true);
    expect(within(form).getByText(/^You already have Write access until/u)).toBeDefined();
  });

  it("ask for a justification once the member leaves it blank", async () => {
    await openAtMock(`/catalog?resource=${DESIGN_LIBRARY}`);
    const form = await openForm();
    const field = within(form).getByLabelText(/Justification/u);
    expect(field.getAttribute("aria-invalid")).not.toBe("true");

    await settle(() => {
      field.focus();
      field.blur();
    });

    expect(field.getAttribute("aria-invalid")).toBe("true");
  });

  it("offer no form for a resource closed for requests", async () => {
    await openAtMock(`/catalog?resource=${PAYROLL_RECORDS}`);
    const details = await panel("Resource details");

    expect(within(details).queryByRole("button", { name: "Request access" })).toBeNull();
  });
});
