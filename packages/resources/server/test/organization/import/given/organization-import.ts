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
import type { BlackBox, BlackBoxScope } from "@spine-event-engine/testing";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import {
  ConfirmOrganizationImportSchema,
  PrepareOrganizationImportSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import {
  OrganizationImportViewSchema,
  type OrganizationImportView,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/organization_import_pb.js";
import {
  AccessLevelSchema,
  ImportedOrganization_MemberSchema,
  ImportedOrganization_ResourceTypeSchema,
  ImportedOrganization_ResourceSchema,
  ImportedOrganizationSchema,
  Sensitivity,
  type ImportedOrganization,
  type ImportedOrganization_Member,
  type ImportedOrganization_Resource,
  type ImportedOrganization_ResourceSetting,
  type ImportedOrganization_ResourceType,
  ImportService,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { organizationId, readAll } from "../../../given/resources-context.js";

/** The one type of resource the tests import: a group, restricted, for a day. */
export const GROUP = create(ImportedOrganization_ResourceTypeSchema, {
  name: { value: "group" },
  setting: {
    category: "Google group",
    accessLevel: [create(AccessLevelSchema, { name: "Member", rank: 1 })],
    policy: { maximumDuration: { seconds: 86_400n }, sensitivity: Sensitivity.RESTRICTED },
  },
});

/** Builds a person to import. */
export function importedMember(
  email: string,
  role: OrganizationRole = OrganizationRole.MEMBER,
): ImportedOrganization_Member {
  return create(ImportedOrganization_MemberSchema, { emailAddress: { value: email }, role });
}

/** Builds a group to import, of the kind {@link GROUP}. */
export function importedResource(
  id: string,
  name: string,
  managers: readonly string[] = [],
): ImportedOrganization_Resource {
  return create(ImportedOrganization_ResourceSchema, {
    id: { uuid: id },
    name,
    description: `The Google group "${name}".`,
    type: GROUP.name,
    manager: managers.map((email) => ({ value: email })),
  });
}

/** Builds an organization as Google Workspace describes it, with the kind {@link GROUP}. */
export function importedOrganization(
  members: readonly ImportedOrganization_Member[],
  resources: readonly ImportedOrganization_Resource[] = [],
): ImportedOrganization {
  return create(ImportedOrganizationSchema, {
    source: { service: ImportService.GOOGLE_WORKSPACE, name: "acme.example" },
    member: [...members],
    resourceType: [GROUP],
    resource: [...resources],
  });
}

/** Posts `PrepareOrganizationImport` for the tenant organization. */
export function prepareImport(
  scope: BlackBoxScope,
  preparedBy: string,
  organization: ImportedOrganization,
) {
  return scope.post(
    PrepareOrganizationImportSchema,
    create(PrepareOrganizationImportSchema, {
      id: { value: organizationId },
      preparedBy: { uuid: preparedBy },
      organization,
    }),
  );
}

/** The choices of an organization administrator who confirms an import. */
export interface ImportChoices {
  /** The prepared people to import, by email address. */
  readonly members: readonly string[];
  /** The resources to import as the type the import gave them. */
  readonly resources: readonly string[];
  /** The resources to import as a type of their own, by identifier. None when left out. */
  readonly own?: ReadonlyMap<string, ImportedOrganization_ResourceSetting>;
  /** The types with the setting the organization administrator chose. None when left out. */
  readonly resourceType?: readonly ImportedOrganization_ResourceType[];
}

/** Posts `ConfirmOrganizationImport` for the tenant organization. */
export function confirmImport(scope: BlackBoxScope, confirmedBy: string, choices: ImportChoices) {
  return scope.post(
    ConfirmOrganizationImportSchema,
    create(ConfirmOrganizationImportSchema, {
      id: { value: organizationId },
      confirmedBy: { uuid: confirmedBy },
      member: choices.members.map((value) => ({ value })),
      resource: [
        ...choices.resources.map((uuid) => ({
          id: { uuid },
          type: { case: "imported" as const, value: GROUP.name ?? { value: "" } },
        })),
        ...[...(choices.own ?? [])].map(([uuid, setting]) => ({
          id: { uuid },
          type: { case: "own" as const, value: setting },
        })),
      ],
      resourceType: [...(choices.resourceType ?? [])],
    }),
  );
}

/**
 * Builds the type {@link GROUP} with the setting an organization administrator
 * chose for it: internal, for some days at most.
 */
export function groupType(days: number): ImportedOrganization_ResourceType {
  return create(ImportedOrganization_ResourceTypeSchema, {
    name: GROUP.name,
    setting: {
      category: GROUP.setting?.category ?? "",
      accessLevel: GROUP.setting?.accessLevel ?? [],
      policy: {
        maximumDuration: { seconds: BigInt(days * 86_400) },
        sensitivity: Sensitivity.INTERNAL,
      },
    },
  });
}

/**
 * Imports the tenant organization: prepares the import with these people and
 * groups, then confirms it with every person and every group.
 */
export async function importOrganization(
  scope: BlackBoxScope,
  importedBy: string,
  members: readonly ImportedOrganization_Member[],
  resources: readonly ImportedOrganization_Resource[],
) {
  await prepareImport(scope, importedBy, importedOrganization(members, resources));
  return confirmImport(scope, importedBy, {
    members: members.map((member) => member.emailAddress?.value ?? ""),
    resources: resources.map((resource) => resource.id?.uuid ?? ""),
  });
}

/**
 * Waits until the view of the import passes a check, and returns it.
 */
export async function awaitImportView(
  box: BlackBox,
  scope: BlackBoxScope,
  accept: (view: OrganizationImportView) => boolean = (view) => view.whenImported !== undefined,
): Promise<OrganizationImportView> {
  const views = await box.eventually(
    () => readAll(scope, OrganizationImportViewSchema, "query-organization-import-view"),
    (rows) => rows.some(accept),
  );
  const found = views.find(accept);
  if (found === undefined) {
    throw new Error("The import of the organization does not show.");
  }
  return found;
}
