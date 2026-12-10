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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "@bufbuild/protobuf";
import {
  GoogleWorkspace_GroupMember_Role,
  GoogleWorkspace_GroupMember_Type,
  GoogleWorkspace_SharedDriveMember_Role,
  GoogleWorkspace_SharedDriveMember_Type,
  GoogleWorkspaceSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";
import { OrganizationSourceReadingFailure } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { RemoteGoogleWorkspaceClient } from "../../../../src/organization/import/google/google-workspace-client.js";
import { FakeGoogle, workspaceOfExample } from "./given/google.js";

const ACCESS = "access-of-olena";

let google: FakeGoogle;

beforeEach(() => {
  google = new FakeGoogle(workspaceOfExample());
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    google.fetch(input, init),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Reads the Workspace through the fake Google. */
function reader(readingMs?: number): RemoteGoogleWorkspaceClient {
  return new RemoteGoogleWorkspaceClient(readingMs === undefined ? {} : { readingMs });
}

describe("The Google Workspaces, read through Google's APIs, should", () => {
  it("list the users, the groups with their members, and the shared drives with theirs, with the access granted, in the terms of Access Desk, and keep the access", async () => {
    const reading = await reader().read(ACCESS);

    expect(reading).toEqual(
      create(GoogleWorkspaceSchema, {
        user: [
          {
            emailAddress: { value: "olena@example.com" },
            alias: [{ value: "o.hrytsenko@example.com" }],
            suspended: false,
            archived: false,
            superAdmin: true,
          },
          {
            emailAddress: { value: "petro@example.com" },
            alias: [],
            suspended: true,
            archived: false,
            superAdmin: false,
          },
        ],
        group: [
          {
            emailAddress: { value: "prod-db-admins@example.com" },
            name: "Production database admins",
            description: "Production access.",
          },
          {
            emailAddress: { value: "all@example.com" },
            name: "Everyone",
            description: "",
          },
        ],
        groupMember: [
          {
            group: { value: "prod-db-admins@example.com" },
            emailAddress: { value: "olena@example.com" },
            type: GoogleWorkspace_GroupMember_Type.USER,
            role: GoogleWorkspace_GroupMember_Role.OWNER,
          },
          {
            group: { value: "all@example.com" },
            emailAddress: { value: "petro@example.com" },
            type: GoogleWorkspace_GroupMember_Type.USER,
            role: GoogleWorkspace_GroupMember_Role.MEMBER,
          },
          // Every user of the Workspace has no email address.
          {
            group: { value: "all@example.com" },
            type: GoogleWorkspace_GroupMember_Type.CUSTOMER,
            role: GoogleWorkspace_GroupMember_Role.MEMBER,
          },
        ],
        sharedDrive: [{ id: { value: "0AFinance" }, name: "Finance reports" }],
        sharedDriveMember: [
          {
            drive: { value: "0AFinance" },
            emailAddress: { value: "olena@example.com" },
            type: GoogleWorkspace_SharedDriveMember_Type.USER,
            role: GoogleWorkspace_SharedDriveMember_Role.ORGANIZER,
          },
          // A domain has no email address.
          {
            drive: { value: "0AFinance" },
            type: GoogleWorkspace_SharedDriveMember_Type.DOMAIN,
            role: GoogleWorkspace_SharedDriveMember_Role.READER,
          },
        ],
      }),
    );
    expect(google.requests.every((request) => request.authorization === `Bearer ${ACCESS}`)).toBe(
      true,
    );
  });

  it("ask Google's own APIs for every page, the members of nested groups, and the shared drives as the Workspace's administrator sees them", async () => {
    await reader().read(ACCESS);

    const asked = (address: string) =>
      google.requests.filter((request) => request.address === address);
    expect(
      asked("https://admin.googleapis.com/admin/directory/v1/users").map((request) =>
        request.query.get("pageToken"),
      ),
    ).toEqual([null, "second"]);
    expect(
      asked("https://admin.googleapis.com/admin/directory/v1/groups")[0]?.query.get("customer"),
    ).toBe("my_customer");
    expect(
      asked(
        "https://admin.googleapis.com/admin/directory/v1/groups/all%40example.com/members",
      )[0]?.query.get("includeDerivedMembership"),
    ).toBe("true");
    expect(
      asked("https://www.googleapis.com/drive/v3/drives")[0]?.query.get("useDomainAdminAccess"),
    ).toBe("true");
    expect(
      asked("https://www.googleapis.com/drive/v3/files/0AFinance/permissions")[0]?.query.get(
        "useDomainAdminAccess",
      ),
    ).toBe("true");
  });

  it("fail with 'NOT_PERMITTED' when Google does not let the account read the users", async () => {
    google.refuse("https://admin.googleapis.com/admin/directory/v1/users", 403);

    await expect(reader().read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.NOT_PERMITTED,
    });
  });

  it("fail with 'NOT_PERMITTED' when Google does not let the account read the shared drives", async () => {
    google.refuse("https://www.googleapis.com/drive/v3/drives", 403);

    await expect(reader().read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.NOT_PERMITTED,
    });
  });

  it("fail with 'AUTHORIZATION_ENDED' when the access ended", async () => {
    google.refuse("https://admin.googleapis.com/admin/directory/v1/groups", 401);

    await expect(reader().read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.AUTHORIZATION_ENDED,
    });
  });

  it("ask again when Google fails to answer, and fail with 'UNAVAILABLE' when it keeps failing", async () => {
    google.refuse("https://admin.googleapis.com/admin/directory/v1/groups", 503, 1);

    expect(await reader().read(ACCESS)).toMatchObject({ group: [{}, {}] });

    google.refuse("https://admin.googleapis.com/admin/directory/v1/groups", 503);

    await expect(reader().read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.UNAVAILABLE,
    });
  });

  it("ask again when Google refuses for being asked too often, and fail with 'UNAVAILABLE' when it keeps refusing", async () => {
    google.limit("https://admin.googleapis.com/admin/directory/v1/groups", 1);

    expect(await reader().read(ACCESS)).toMatchObject({ group: [{}, {}] });

    google.limit("https://admin.googleapis.com/admin/directory/v1/groups");

    await expect(reader().read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.UNAVAILABLE,
    });
  });

  it("fail with 'TOO_LONG' when reading takes longer than an import waits", async () => {
    google.delay("https://admin.googleapis.com/admin/directory/v1/groups", 2_000);

    await expect(reader(200).read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.TOO_LONG,
    });
  });

  it("fail with 'UNEXPECTED_ANSWER' when Google answers in a way no reading expects", async () => {
    google.refuse("https://admin.googleapis.com/admin/directory/v1/users", 400);

    await expect(reader().read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.UNEXPECTED_ANSWER,
    });

    google = new FakeGoogle(workspaceOfExample());
    google.garble("https://admin.googleapis.com/admin/directory/v1/groups");

    await expect(reader().read(ACCESS)).rejects.toMatchObject({
      reason: OrganizationSourceReadingFailure.UNEXPECTED_ANSWER,
    });
  });

  it("leave out a group that is gone by the time its members are listed", async () => {
    google.refuse(
      "https://admin.googleapis.com/admin/directory/v1/groups/all%40example.com/members",
      404,
    );

    const reading = await reader().read(ACCESS);

    expect(reading.group.map((group) => group.emailAddress?.value)).toEqual([
      "prod-db-admins@example.com",
    ]);
    expect(reading.groupMember.map((member) => member.group?.value)).toEqual([
      "prod-db-admins@example.com",
    ]);
  });

  it("leave out a shared drive that is gone by the time its members are listed", async () => {
    google.refuse("https://www.googleapis.com/drive/v3/files/0AFinance/permissions", 404);

    const reading = await reader().read(ACCESS);

    expect(reading.sharedDrive).toEqual([]);
    expect(reading.sharedDriveMember).toEqual([]);
  });
});
