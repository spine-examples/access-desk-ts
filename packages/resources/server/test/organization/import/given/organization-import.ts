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

import { create, equals } from "@bufbuild/protobuf";
import type { BlackBox, BlackBoxScope } from "@spine-event-engine/testing";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import {
  ConfirmOrganizationImportSchema,
  PrepareOrganizationImportSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import {
  OrganizationImportSchema,
  type OrganizationImport,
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
  type ImportedOrganization_ResourceType,
  ImportService,
  type OrganizationSource,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { organizationId, readAll, sourceAnswering } from "../../../given/resources-context.js";

/** The one type of resource the tests import: a group, restricted, for a day. */
export const GROUP = create(ImportedOrganization_ResourceTypeSchema, {
  name: { value: "group" },
  category: "Google group",
  policy: {
    accessLevel: [create(AccessLevelSchema, { name: "Member", rank: 1 })],
    maximumDuration: { seconds: 86_400n },
    sensitivity: Sensitivity.RESTRICTED,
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

/**
 * Posts `PrepareOrganizationImport` for the tenant organization, with an
 * access to the outside system that holds these people and resources.
 */
export function prepareImport(
  scope: BlackBoxScope,
  preparedBy: string,
  organization: ImportedOrganization,
) {
  return prepareImportWith(scope, preparedBy, sourceAnswering(organization));
}

/**
 * Posts `PrepareOrganizationImport` for the tenant organization, from an
 * outside system with an access.
 */
export function prepareImportWith(
  scope: BlackBoxScope,
  preparedBy: string,
  source: OrganizationSource,
) {
  return scope.post(
    PrepareOrganizationImportSchema,
    create(PrepareOrganizationImportSchema, {
      id: { value: organizationId },
      source,
      preparedBy: { uuid: preparedBy },
    }),
  );
}

/**
 * Prepares the import of the tenant organization with these people and
 * resources, and waits until the import holds them.
 */
export async function prepareAndAwaitImport(
  box: BlackBox,
  scope: BlackBoxScope,
  preparedBy: string,
  organization: ImportedOrganization,
): Promise<OrganizationImport> {
  await prepareImport(scope, preparedBy, organization);
  return awaitImport(
    box,
    scope,
    (state) =>
      state.organization !== undefined &&
      equals(ImportedOrganizationSchema, state.organization, organization),
  );
}

/** The choices of an organization administrator who confirms an import. */
export interface ImportChoices {
  /** The prepared people to import, by email address. */
  readonly members: readonly string[];
  /** The resources to import as the type the import gave them. */
  readonly resources: readonly string[];
  /** The resources to import as a type of their own, by identifier. None when left out. */
  readonly own?: ReadonlyMap<string, ImportedOrganization_ResourceType>;
  /** The types with the category and policy the organization administrator chose. None when left out. */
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
        ...[...(choices.own ?? [])].map(([uuid, type]) => ({
          id: { uuid },
          type: { case: "own" as const, value: type },
        })),
      ],
      resourceType: [...(choices.resourceType ?? [])],
    }),
  );
}

/**
 * Builds the type {@link GROUP} with the policy an organization administrator
 * chose for it: internal, for some days at most.
 */
export function groupType(days: number): ImportedOrganization_ResourceType {
  return create(ImportedOrganization_ResourceTypeSchema, {
    name: GROUP.name,
    category: GROUP.category,
    policy: {
      accessLevel: GROUP.policy?.accessLevel ?? [],
      maximumDuration: { seconds: BigInt(days * 86_400) },
      sensitivity: Sensitivity.INTERNAL,
    },
  });
}

/**
 * Imports the tenant organization: prepares the import with these people and
 * groups, then confirms it with every person and every group.
 */
export async function importOrganization(
  box: BlackBox,
  scope: BlackBoxScope,
  importedBy: string,
  members: readonly ImportedOrganization_Member[],
  resources: readonly ImportedOrganization_Resource[],
) {
  await prepareAndAwaitImport(box, scope, importedBy, importedOrganization(members, resources));
  return confirmImport(scope, importedBy, {
    members: members.map((member) => member.emailAddress?.value ?? ""),
    resources: resources.map((resource) => resource.id?.uuid ?? ""),
  });
}

/**
 * Waits until the import, as its organization administrators read it, passes
 * a check, and returns it.
 */
export async function awaitImport(
  box: BlackBox,
  scope: BlackBoxScope,
  accept: (state: OrganizationImport) => boolean = (state) => state.whenImported !== undefined,
): Promise<OrganizationImport> {
  const imports = await box.eventually(
    () => readAll(scope, OrganizationImportSchema, "query-organization-import"),
    (rows) => rows.some(accept),
  );
  const found = imports.find(accept);
  if (found === undefined) {
    throw new Error("The import of the organization does not show.");
  }
  return found;
}
