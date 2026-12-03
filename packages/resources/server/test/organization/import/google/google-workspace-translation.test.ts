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
import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import {
  ImportService,
  Sensitivity,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { GoogleWorkspaceTranslation } from "../../../../src/organization/import/google/google-workspace-translation.js";
import { googleWorkspace, managersOf, workspaceOfGroups } from "./given/google-workspace.js";

const workspace = googleWorkspace();

/** The organization the Workspace is of. */
const acme = create(OrganizationIdSchema, { value: "acme" });

const organization = GoogleWorkspaceTranslation.organization(workspace, acme);

describe("The translation of a Google Workspace should", () => {
  it("import the users who are neither suspended nor archived, a super admin as an organization administrator, and the people from outside who manage a resource", () => {
    expect(organization.member.map((member) => [member.emailAddress?.value, member.role])).toEqual([
      ["lev@example.org", OrganizationRole.MEMBER],
      ["olena@example.com", OrganizationRole.ADMINISTRATOR],
      ["taras@example.com", OrganizationRole.MEMBER],
      ["iryna@example.com", OrganizationRole.MEMBER],
      // A member of a group from outside who manages nothing is not imported.
      ["contractor@partner.example.org", OrganizationRole.MEMBER],
      ["anna@partner.example.org", OrganizationRole.MEMBER],
      ["bohdan@partner.example.org", OrganizationRole.MEMBER],
      ["vira@partner.example.org", OrganizationRole.MEMBER],
    ]);
  });

  it("offer every group with an address and every shared drive, each under a name no other has", () => {
    expect(organization.resource.map((resource) => [resource.name, resource.type?.value])).toEqual([
      ["Production database admins", "group"],
      ["Everyone", "group"],
      ["Finance reports", "group"],
      ["everyone (partners@example.com)", "group"],
      ["quiet@example.com", "group"],
      ["Finance reports (shared drive)", "shared-drive"],
      ["0AQuiet", "shared-drive"],
      ["Finance reports (shared drive 0AFinanceArchive)", "shared-drive"],
    ]);
    const [database, , , , , drive] = organization.resource;
    expect(database?.id?.uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(database?.id?.uuid).not.toBe(drive?.id?.uuid);
  });

  it("number the name of a group whose every other name a group took before", () => {
    const named = GoogleWorkspaceTranslation.organization(
      workspaceOfGroups([
        ["a@example.com", "Team"],
        ["c@example.com", "Team (b@example.com)"],
        ["b@example.com", "Team"],
      ]),
      acme,
    );

    expect(named.resource.map((resource) => resource.name)).toEqual([
      "Team",
      "Team (b@example.com)",
      "Team (b@example.com) (2)",
    ]);
  });

  it("describe a group or a shared drive Google gives no description by its address or name", () => {
    expect(
      organization.resource
        .filter((resource) => ["quiet@example.com", "0AQuiet"].includes(resource.name))
        .map((resource) => resource.description),
    ).toEqual([
      "The Google group quiet@example.com.",
      'The shared drive "0AQuiet" in Google Drive.',
    ]);
  });

  it("give a group or a shared drive the same identifier at every translation, and another in another organization", () => {
    const identifiers = (id: string) =>
      GoogleWorkspaceTranslation.organization(
        workspace,
        create(OrganizationIdSchema, { value: id }),
      ).resource.map((resource) => resource.id?.uuid);

    expect(identifiers("acme")).toEqual(identifiers("acme"));
    const [group] = identifiers("acme");
    expect(identifiers("initech")).not.toContain(group);
  });

  it("make the owners and managers of a group its managers, by their primary addresses", () => {
    expect(managersOf(organization, "Production database admins")).toEqual([
      "taras@example.com",
      "contractor@partner.example.org",
    ]);
    // An owner under an alias, and neither inactive users nor owners that are not people.
    expect(managersOf(organization, "Everyone")).toEqual(["olena@example.com"]);
  });

  it("make the Managers of a shared drive its managers, every member of a group of Managers included", () => {
    // Iryna is a Manager of the drive herself, and through the finance team's group, with Taras.
    expect(managersOf(organization, "Finance reports (shared drive)")).toEqual([
      "iryna@example.com",
      "taras@example.com",
    ]);
  });

  it("describe each type with the setting it suggests", () => {
    const [group, drive] = organization.resourceType;

    expect(group).toMatchObject({
      name: { value: "group" },
      setting: {
        category: "Google group",
        policy: {
          sensitivity: Sensitivity.RESTRICTED,
          maximumDuration: { seconds: 2_592_000n },
        },
      },
    });
    expect(group?.setting?.accessLevel.map((level) => level.name)).toEqual(["Member"]);
    expect(drive).toMatchObject({
      name: { value: "shared-drive" },
      setting: {
        category: "Shared drive",
        policy: {
          sensitivity: Sensitivity.INTERNAL,
          maximumDuration: { seconds: 7_776_000n },
        },
      },
    });
    expect(drive?.setting?.accessLevel.map((level) => level.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it("name Google Workspace as the source, under the domain most of its users have", () => {
    expect(organization.source).toMatchObject({
      service: ImportService.GOOGLE_WORKSPACE,
      name: "example.com",
    });
  });
});
