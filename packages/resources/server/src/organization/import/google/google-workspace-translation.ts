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
import type { OrganizationId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import type { EmailAddress } from "@spine-event-engine/proto";
import {
  GoogleWorkspace_GroupMember_Role,
  GoogleWorkspace_GroupMember_Type,
  GoogleWorkspace_SharedDriveMember_Role,
  GoogleWorkspace_SharedDriveMember_Type,
  type GoogleWorkspace,
} from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";
import {
  ImportedOrganization_MemberSchema,
  ImportedOrganization_ResourceSchema,
  ImportedOrganization_ResourceTypeSchema,
  ImportedOrganizationSchema,
  ImportService,
  Sensitivity,
  type ImportedOrganization,
  type ImportedOrganization_Resource,
  type ImportedOrganization_ResourceType,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { NameBasedUuids } from "../../../uuid/name-based-uuids.js";

/** The members of a group and those of them who manage it, by their primary addresses. */
interface GroupMembers {
  readonly members: Set<string>;
  readonly managers: Set<string>;
}

/**
 * Finds the primary address a person listed in the Workspace is imported
 * under, or nothing for a suspended or archived user.
 */
type PersonOf = (email: string) => string | undefined;

/**
 * The namespace of the identifiers the import gives the resources of a
 * Workspace: a version 4 UUID made once for the import.
 */
const RESOURCE_NAMESPACE = "bc6189a8-7230-452e-a701-652b14bc6c17";

/** The type of a group, which offers membership, restricted, for 30 days at most. */
const GROUP_TYPE: ImportedOrganization_ResourceType = create(
  ImportedOrganization_ResourceTypeSchema,
  {
    name: { value: "group" },
    setting: {
      category: "Google group",
      accessLevel: [{ name: "Member", rank: 1, description: "A member of the group." }],
      policy: {
        maximumDuration: { seconds: BigInt(30 * 24 * 60 * 60) },
        sensitivity: Sensitivity.RESTRICTED,
      },
    },
  },
);

/** The type of a shared drive, internal, for 90 days at most. */
const DRIVE_TYPE: ImportedOrganization_ResourceType = create(
  ImportedOrganization_ResourceTypeSchema,
  {
    name: { value: "shared-drive" },
    setting: {
      category: "Shared drive",
      accessLevel: [
        { name: "Viewer", rank: 1, description: "Sees the files." },
        { name: "Commenter", rank: 2, description: "Sees the files and comments on them." },
        { name: "Contributor", rank: 3, description: "Adds and edits files." },
        { name: "Content manager", rank: 4, description: "Adds, edits, moves, and deletes files." },
        {
          name: "Manager",
          rank: 5,
          description: "Manages the files, the members, and the settings.",
        },
      ],
      policy: {
        maximumDuration: { seconds: BigInt(90 * 24 * 60 * 60) },
        sensitivity: Sensitivity.INTERNAL,
      },
    },
  },
);

/**
 * The translation of an organization's Google Workspace into the people and
 * resources to import.
 */
export const GoogleWorkspaceTranslation = {
  /**
   * Translates a Workspace into the organization it describes.
   *
   * - The users who are neither suspended nor archived are imported. A super
   *   admin becomes an organization administrator.
   * - Every group and shared drive is offered as a resource. Its identifier
   *   follows from the organization and from the group's address or the
   *   drive's ID, so every preparation gives it the same one.
   * - A group is managed by its owners and managers, a shared drive by its
   *   Managers, those of a group with that role included. A person listed
   *   under an alias is known by their primary address. A suspended or
   *   archived user manages nothing.
   * - A resource gets a name no other has: a group with a name taken gets its
   *   address after the name, a shared drive gets " (shared drive)", and a
   *   name taken even so gets a number, " (2)" and on.
   * - People outside the Workspace are imported when they manage a resource.
   * - The source is Google Workspace, under the domain most of its users have.
   *
   * @param workspace The users, groups, and shared drives of the Workspace.
   * @param id The organization the Workspace is of.
   * @returns The organization as the Workspace describes it.
   */
  organization(workspace: GoogleWorkspace, id: OrganizationId): ImportedOrganization {
    const primaryAddresses = new Map<string, string>();
    const inactive = new Set<string>();
    const people = new Map<string, OrganizationRole>();
    for (const user of workspace.user) {
      const email = addressOf(user.emailAddress);
      if (email === "") {
        continue;
      }
      primaryAddresses.set(email, email);
      for (const alias of user.alias) {
        const aliasAddress = addressOf(alias);
        if (aliasAddress !== "") {
          primaryAddresses.set(aliasAddress, email);
        }
      }
      if (user.suspended || user.archived) {
        inactive.add(email);
      } else {
        people.set(
          email,
          user.superAdmin ? OrganizationRole.ADMINISTRATOR : OrganizationRole.MEMBER,
        );
      }
    }
    const personOf: PersonOf = (email) => {
      const primary = primaryAddresses.get(email) ?? email;
      return inactive.has(primary) ? undefined : primary;
    };
    const domain = domainOf([...people.keys()]);
    const groupMembers = groupMembersOf(workspace, personOf);
    const takenNames = new Set<string>();
    const resources = [
      ...groupsOf(workspace, id, groupMembers, takenNames),
      ...drivesOf(workspace, id, personOf, groupMembers, takenNames),
    ];
    for (const resource of resources) {
      for (const manager of resource.manager) {
        if (!people.has(manager.value)) {
          people.set(manager.value, OrganizationRole.MEMBER);
        }
      }
    }
    return create(ImportedOrganizationSchema, {
      source: { service: ImportService.GOOGLE_WORKSPACE, name: domain },
      member: [...people].map(([email, role]) =>
        create(ImportedOrganization_MemberSchema, { emailAddress: { value: email }, role }),
      ),
      resourceType: [GROUP_TYPE, DRIVE_TYPE],
      resource: resources,
    });
  },
};

/** Reads the members of every group, by the group's address. */
function groupMembersOf(workspace: GoogleWorkspace, personOf: PersonOf): Map<string, GroupMembers> {
  const groups = new Map<string, GroupMembers>();
  for (const member of workspace.groupMember) {
    const group = addressOf(member.group);
    const email = addressOf(member.emailAddress);
    if (group === "" || email === "" || member.type !== GoogleWorkspace_GroupMember_Type.USER) {
      continue;
    }
    const person = personOf(email);
    if (person === undefined) {
      continue;
    }
    const listed = groups.get(group) ?? { members: new Set(), managers: new Set() };
    listed.members.add(person);
    if (
      member.role === GoogleWorkspace_GroupMember_Role.OWNER ||
      member.role === GoogleWorkspace_GroupMember_Role.MANAGER
    ) {
      listed.managers.add(person);
    }
    groups.set(group, listed);
  }
  return groups;
}

/** Reads the groups of the Workspace as resources to offer. */
function groupsOf(
  workspace: GoogleWorkspace,
  organization: OrganizationId,
  members: ReadonlyMap<string, GroupMembers>,
  takenNames: Set<string>,
): ImportedOrganization_Resource[] {
  return workspace.group.flatMap((group) => {
    const email = addressOf(group.emailAddress);
    if (email === "") {
      return [];
    }
    const name = group.name.trim() || email;
    return [
      resourceOf(organization, GROUP_TYPE, email, {
        name: uniqueName(takenNames, name, `${name} (${email})`),
        description: group.description.trim() || `The Google group ${email}.`,
        managers: members.get(email)?.managers ?? [],
      }),
    ];
  });
}

/** Reads the shared drives of the Workspace as resources to offer. */
function drivesOf(
  workspace: GoogleWorkspace,
  organization: OrganizationId,
  personOf: PersonOf,
  groups: ReadonlyMap<string, GroupMembers>,
  takenNames: Set<string>,
): ImportedOrganization_Resource[] {
  const managers = new Map<string, Set<string>>();
  for (const permission of workspace.sharedDriveMember) {
    const drive = permission.drive?.value.trim() ?? "";
    const email = addressOf(permission.emailAddress);
    if (
      drive === "" ||
      email === "" ||
      permission.role !== GoogleWorkspace_SharedDriveMember_Role.ORGANIZER
    ) {
      continue;
    }
    const person = personOf(email);
    const people =
      permission.type === GoogleWorkspace_SharedDriveMember_Type.GROUP
        ? [...(groups.get(email)?.members ?? [])]
        : permission.type === GoogleWorkspace_SharedDriveMember_Type.USER && person !== undefined
          ? [person]
          : [];
    const driveManagers = managers.get(drive) ?? new Set<string>();
    for (const person of people) {
      driveManagers.add(person);
    }
    managers.set(drive, driveManagers);
  }
  return workspace.sharedDrive.flatMap((drive) => {
    const id = drive.id?.value.trim() ?? "";
    if (id === "") {
      return [];
    }
    const name = drive.name.trim() || id;
    return [
      resourceOf(organization, DRIVE_TYPE, id, {
        name: uniqueName(
          takenNames,
          name,
          `${name} (shared drive)`,
          `${name} (shared drive ${id})`,
        ),
        description: `The shared drive "${name}" in Google Drive.`,
        managers: managers.get(id) ?? [],
      }),
    ];
  });
}

/**
 * Builds a resource to offer, with the identifier that follows from the
 * organization, the type, and what the resource is in the Workspace.
 */
function resourceOf(
  organization: OrganizationId,
  type: ImportedOrganization_ResourceType,
  key: string,
  resource: { name: string; description: string; managers: Iterable<string> },
): ImportedOrganization_Resource {
  return create(ImportedOrganization_ResourceSchema, {
    id: {
      uuid: NameBasedUuids.of(
        RESOURCE_NAMESPACE,
        `${organization.value}/${type.name?.value ?? ""}:${key}`,
      ),
    },
    name: resource.name,
    description: resource.description,
    type: type.name,
    manager: [...resource.managers].map((value) => ({ value })),
  });
}

/**
 * Picks the first name no resource has yet, whatever its case, and takes it.
 * When every choice is taken, the last one gets the first free number from 2.
 */
function uniqueName(taken: Set<string>, ...choices: [string, ...string[]]): string {
  let name = choices.find((choice) => !taken.has(choice.toLowerCase()));
  const last = choices[choices.length - 1] ?? choices[0];
  for (let number = 2; name === undefined; number++) {
    const numbered = `${last} (${number.toString()})`;
    if (!taken.has(numbered.toLowerCase())) {
      name = numbered;
    }
  }
  taken.add(name.toLowerCase());
  return name;
}

/** Finds the domain most of the addresses have, or nothing when there are none. */
function domainOf(addresses: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const address of addresses) {
    const domain = address.slice(address.indexOf("@") + 1);
    counts.set(domain, (counts.get(domain) ?? 0) + 1);
  }
  let most = "";
  for (const [domain, count] of counts) {
    if (count > (counts.get(most) ?? 0)) {
      most = domain;
    }
  }
  return most;
}

/** Normalizes an email address: trimmed, in lower case, or nothing when there is none. */
function addressOf(email: EmailAddress | undefined): string {
  return (email?.value ?? "").trim().toLowerCase();
}
