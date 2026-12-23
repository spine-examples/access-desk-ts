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

import { within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AccessGrantViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import {
  SOURCE_REPOSITORIES_GRANT,
  STAGING_CLUSTER_GRANT,
} from "../../../api/mock/given/mock-api.js";
import {
  RESOURCE,
  extensionOf,
  grantOf,
  openHolding,
  requestOf,
} from "../../../app/given/records.js";
import {
  detailIn,
  followIn,
  linesIn,
  openAtMock,
  panel,
  pressIn,
  stopMocks,
} from "../../../app/given/workspace.js";
import { settle } from "../../../given/scripted-server.js";
import { closedResource, extendBy, sentOn } from "./given/grant-sheet.js";

describe("GrantSheet should", () => {
  afterEach(stopMocks);

  it("request an extension, and show that it waits for a manager", async () => {
    await openAtMock(`/access?grant=${SOURCE_REPOSITORIES_GRANT}`);
    await pressIn(await panel("Access details"), "Request extension");
    const form = await panel("Request extension");

    await extendBy(form, "10");
    await pressIn(form, "Submit request");

    await within(form).findByRole("heading", { name: "Extension requested" });
    expect(detailIn(form, "Justification")).toBe("The invoices take longer.");
  });

  it("permit no more time than the resource does", async () => {
    await openAtMock(`/access?grant=${SOURCE_REPOSITORIES_GRANT}`);
    await pressIn(await panel("Access details"), "Request extension");
    const form = await panel("Request extension");

    await extendBy(form, "31");

    expect(
      within(form).getByRole<HTMLButtonElement>("button", { name: "Submit request" }).disabled,
    ).toBe(true);
  });

  it("offer no second extension while one waits for a manager", async () => {
    await openAtMock(`/access?grant=${STAGING_CLUSTER_GRANT}`);
    const details = await panel("Access details");

    expect(within(details).queryByRole("button", { name: "Request extension" })).toBeNull();
    expect(within(details).getByRole("link", { name: /^Extension/u })).toBeDefined();
  });

  it("offer no extension while a request for the same resource waits for a manager, and lead to it", async () => {
    const active = grantOf("Read", -1, 1);
    const stronger = requestOf("Write");
    await openHolding(`/access?grant=${active.id?.uuid ?? ""}`, {
      resources: [RESOURCE],
      grants: [active],
      requests: [stronger],
    });
    const details = await panel("Access details");

    expect(within(details).queryByRole("button", { name: "Request extension" })).toBeNull();
    expect(
      within(details).getByText(/^You already have a request for Production database/u),
    ).toBeDefined();
    await followIn(details, "Open it");
    expect(detailIn(await panel("Request details"), "Access level")).toBe("Write");
  });

  it("offer no extension while the resource is closed for requests, and say so", async () => {
    const active = grantOf("Read", -1, 1);
    await openHolding(`/access?grant=${active.id?.uuid ?? ""}`, {
      resources: [closedResource()],
      grants: [active],
    });
    const details = await panel("Access details");

    expect(within(details).queryByRole("button", { name: "Request extension" })).toBeNull();
    expect(within(details).getByText(/is closed for requests/u)).toBeDefined();
  });

  it("say that the access ended while the form was open", async () => {
    const active = grantOf("Read", -1, 1);
    const server = await openHolding(`/access?grant=${active.id?.uuid ?? ""}`, {
      resources: [RESOURCE],
      grants: [active],
    });
    await pressIn(await panel("Access details"), "Request extension");
    const form = await panel("Request extension");

    await settle(() =>
      server.subscriptions[0]?.bring(AccessGrantViewSchema, { ...active, revoked: true }),
    );

    expect(within(form).getByText(/^This access has ended/u)).toBeDefined();
    expect(
      within(form).getByRole<HTMLButtonElement>("button", { name: "Submit request" }).disabled,
    ).toBe(true);
  });

  it("list the requests behind the access in the order the member sent them", async () => {
    const first = sentOn(-5, requestOf("Read"), AccessRequestStatus.APPROVED);
    const active = grantOf("Read", -4, 1, { request: first.id });
    const canceled = sentOn(-3, extensionOf(active, 3), AccessRequestStatus.CANCELED);
    const waiting = sentOn(-1, extensionOf(active, 2), AccessRequestStatus.PENDING);
    await openHolding(`/access?grant=${active.id?.uuid ?? ""}`, {
      resources: [RESOURCE],
      grants: [active],
      requests: [waiting, canceled, first],
    });

    const lines = linesIn(await panel("Access details"), "Requests");
    expect(lines[0]).toMatch(/^Request.*Approved$/u);
    expect(lines[1]).toMatch(/^Extension.*Canceled$/u);
    expect(lines[2]).toMatch(/^Extension.*Pending$/u);
  });
});
