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
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  GoogleWorkspace_GroupMember_Role,
  GoogleWorkspace_GroupMember_Type,
  GoogleWorkspace_SharedDriveMember_Role,
  GoogleWorkspace_SharedDriveMember_Type,
  GoogleWorkspaceAccessSchema,
  GoogleWorkspaceSchema,
  type GoogleWorkspace,
  type GoogleWorkspaceAccess,
} from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";
import type {
  ImportedOrganization,
  OrganizationSourceReadingFailure,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import type { GoogleWorkspaceClient } from "../../../../../src/organization/import/google/google-workspace-client.js";
import { GoogleWorkspaceTranslation } from "../../../../../src/organization/import/google/google-workspace-translation.js";
import { OrganizationSourceReadingError } from "../../../../../src/organization/import/organization-source-reader.js";
import { organizationId } from "../../../../given/resources-context.js";

/**
 * Builds the Workspace of `example.com`, with each case the translation tells
 * apart.
 */
export function googleWorkspace(): GoogleWorkspace {
  const user = (email: string, alias: string[] = []) => ({
    emailAddress: { value: email },
    alias: alias.map((value) => ({ value })),
    suspended: false,
    archived: false,
    superAdmin: false,
  });
  const { OWNER, MANAGER, MEMBER } = GoogleWorkspace_GroupMember_Role;
  const member = (
    group: string,
    email: string,
    role = MEMBER,
    type = GoogleWorkspace_GroupMember_Type.USER,
  ) => ({
    group: { value: group },
    emailAddress: { value: email },
    type,
    role,
  });
  const { USER, GROUP, DOMAIN } = GoogleWorkspace_SharedDriveMember_Type;
  const { ORGANIZER, WRITER, READER } = GoogleWorkspace_SharedDriveMember_Role;
  const drive = { value: "0AFinanceReportsUk9PVA" };
  return create(GoogleWorkspaceSchema, {
    user: [
      // The first user is of a domain fewer users have.
      user("lev@example.org"),
      { ...user("olena@example.com", ["o.hrytsenko@example.com"]), superAdmin: true },
      user("taras@example.com"),
      user("iryna@example.com"),
      { ...user("petro@example.com"), suspended: true },
      { ...user("oksana@example.com", ["o.k@example.com"]), archived: true },
    ],
    group: [
      {
        emailAddress: { value: "prod-db-admins@example.com" },
        name: "Production database admins",
        description: "Administrative access to the production PostgreSQL cluster, read and write.",
      },
      {
        emailAddress: { value: "all@example.com" },
        name: "Everyone",
        description: "Company-wide announcements.",
      },
      {
        emailAddress: { value: "finance-team@example.com" },
        name: "Finance reports",
        description: "The finance team.",
      },
      // A group with the name of another, whatever its case.
      {
        emailAddress: { value: "partners@example.com" },
        name: "everyone",
        description: "The partners.",
      },
      // A group Google gives no name or description.
      { emailAddress: { value: "quiet@example.com" }, name: "", description: "" },
      // A group Google gives no address.
      { name: "Without an address", description: "" },
    ],
    groupMember: [
      member("prod-db-admins@example.com", "taras@example.com", OWNER),
      member("prod-db-admins@example.com", "o.hrytsenko@example.com"),
      member("prod-db-admins@example.com", "contractor@partner.example.org", MANAGER),
      member("all@example.com", "olena@example.com"),
      member("all@example.com", "taras@example.com"),
      member("all@example.com", "iryna@example.com"),
      member("all@example.com", "friend@elsewhere.example.net"),
      // An owner listed under an alias.
      member("all@example.com", "o.hrytsenko@example.com", OWNER),
      // Owners who are suspended or archived, one listed under an alias.
      member("all@example.com", "petro@example.com", OWNER),
      member("all@example.com", "o.k@example.com", OWNER),
      // Owners that are not people: a nested group, and the whole Workspace.
      member(
        "all@example.com",
        "finance-team@example.com",
        OWNER,
        GoogleWorkspace_GroupMember_Type.GROUP,
      ),
      member(
        "all@example.com",
        "workspace@example.com",
        OWNER,
        GoogleWorkspace_GroupMember_Type.CUSTOMER,
      ),
      member("finance-team@example.com", "iryna@example.com", MANAGER),
      member("finance-team@example.com", "taras@example.com"),
      // More managers from outside than users of the Workspace's domain.
      member("partners@example.com", "anna@partner.example.org", MANAGER),
      member("partners@example.com", "bohdan@partner.example.org", MANAGER),
      member("partners@example.com", "vira@partner.example.org", MANAGER),
    ],
    sharedDrive: [
      { id: drive, name: "Finance reports" },
      // A shared drive Google gives no name.
      { id: { value: "0AQuiet" }, name: "" },
      // A shared drive with the name of a group and of another drive.
      { id: { value: "0AFinanceArchive" }, name: "Finance reports" },
    ],
    sharedDriveMember: [
      { drive, emailAddress: { value: "iryna@example.com" }, type: USER, role: ORGANIZER },
      { drive, emailAddress: { value: "finance-team@example.com" }, type: GROUP, role: ORGANIZER },
      { drive, emailAddress: { value: "lev@example.org" }, type: USER, role: WRITER },
      { drive, type: DOMAIN, role: READER },
      // Managers who are suspended or archived.
      { drive, emailAddress: { value: "petro@example.com" }, type: USER, role: ORGANIZER },
      { drive, emailAddress: { value: "o.k@example.com" }, type: USER, role: ORGANIZER },
    ],
  });
}

/** Builds the people and resources the Workspace of `example.com` is translated into for the tenant organization. */
export function translatedGoogleWorkspace(): ImportedOrganization {
  return GoogleWorkspaceTranslation.organization(
    googleWorkspace(),
    create(OrganizationIdSchema, { value: organizationId }),
  );
}

/** Builds a Workspace of one super admin and the groups, each by its address and name. */
export function workspaceOfGroups(groups: readonly (readonly [string, string])[]): GoogleWorkspace {
  return create(GoogleWorkspaceSchema, {
    user: [{ emailAddress: { value: "olena@example.com" }, superAdmin: true }],
    group: groups.map(([email, name]) => ({ emailAddress: { value: email }, name })),
  });
}

/** Lists the managers of a resource the import offers. */
export function managersOf(organization: ImportedOrganization, name: string): string[] | undefined {
  return organization.resource
    .find((resource) => resource.name === name)
    ?.manager.map((manager) => manager.value);
}

/** Builds the access an organization administrator granted at Google. */
export function googleWorkspaceAccess(accessToken: string): GoogleWorkspaceAccess {
  return create(GoogleWorkspaceAccessSchema, { accessToken });
}

/**
 * Creates a client of Google Workspace standing in for Google, which answers
 * a Workspace or fails for a reason, and keeps the access tokens it read with.
 */
export function googleWorkspaceClientAnswering(
  answer: GoogleWorkspace | OrganizationSourceReadingFailure,
  readWith: string[],
): GoogleWorkspaceClient {
  return {
    read: (accessToken) => {
      readWith.push(accessToken);
      return typeof answer === "number"
        ? Promise.reject(new OrganizationSourceReadingError(answer))
        : Promise.resolve(answer);
    },
  };
}
