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
import { Time } from "@spine-event-engine/core/time";
import type { EmailAddress } from "@spine-event-engine/proto";
import {
  Assign,
  Command,
  ProcessManager,
  React,
  Throws,
  type EntityOptions,
} from "@spine-event-engine/server";
import type {
  OrganizationId,
  PersonId,
} from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  PrepareOrganizationImportSchema,
  type ConfirmOrganizationImport,
  type PrepareOrganizationImportFromGoogleWorkspace,
  type PrepareOrganizationImport,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import {
  GoogleWorkspaceReadSchema,
  OrganizationImportConfirmedSchema,
  OrganizationImportedSchema,
  OrganizationImportPreparedSchema,
  OrganizationMemberImportedSchema,
  OrganizationMembersImportCompletedSchema,
  OrganizationMemberNotImportedSchema,
  OrganizationResourceImportedSchema,
  OrganizationResourceNotImportedSchema,
  OrganizationResourcesImportCompletedSchema,
  type GoogleWorkspaceRead,
  type OrganizationImportConfirmed,
  type OrganizationImported,
  type OrganizationImportPrepared,
  type OrganizationMemberImported,
  type OrganizationMembersImportCompleted,
  type OrganizationMemberNotImported,
  type OrganizationResourceImported,
  type OrganizationResourceNotImported,
  type OrganizationResourcesImportCompleted,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import {
  MemberImportFailure,
  ResourceImportFailure,
  ResourceRegistrationFailure,
  type ImportedOrganization,
  type ImportedOrganization_ResourceSetting,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import {
  OrganizationImport_MemberSchema,
  OrganizationImport_ResourceSchema,
  OrganizationImport_Status,
  OrganizationImportSchema,
  type OrganizationImport,
  type OrganizationImport_Resource,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/organization_import_pb.js";
import {
  OrganizationReadingFromGoogleWorkspaceFailed,
  OrganizationAlreadyImported,
  OrganizationImportNotPrepared,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections.js";
import {
  RegisterMemberSchema,
  type RegisterMember,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_commands_pb.js";
import type {
  MemberRegistered,
  MemberRegistrationFailed,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import type { MemberAlreadyRegistered } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_rejections_pb.js";
import {
  RegisterResourceSchema,
  type RegisterResource,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_commands_pb.js";
import type {
  ResourceRegistered,
  ResourceRegistrationFailed,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_events_pb.js";
import { GoogleWorkspaceTranslation } from "./google/google-workspace-translation.js";
import {
  GoogleWorkspaceReadingError,
  type GoogleWorkspaceClient,
} from "./google/google-workspace-client.js";
import type { GoogleWorkspace } from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";

/**
 * The import of an organization's members and resources from an outside
 * system.
 *
 * An organization is imported once.
 *
 * 1. An organization administrator prepares the import from the outside
 *    system, with the access they granted there. The import reads what the
 *    system holds, then translates it into the people and resources to
 *    import. Preparing it again before confirming replaces what was prepared.
 * 2. The organization administrator looks it over, and confirms the import:
 *    the people and the resources to import, and the catalog category,
 *    access levels, longest access, and sensitivity of each resource.
 * 3. Every member is registered at once. A person of another organization is
 *    not imported. A person who is a member already counts as imported.
 * 4. Once every member was imported or could not be, every chosen resource is
 *    registered at once. A resource is managed by those of its managers who
 *    were imported, or by the organization administrator who confirmed when
 *    none was. A resource whose name is taken is not imported.
 * 5. Once every resource was imported or could not be, the organization is
 *    imported.
 *
 * The outside systems an organization is imported from:
 *
 * - Google Workspace.
 */
export class OrganizationImportProcessManager extends ProcessManager<
  OrganizationId,
  typeof OrganizationImportSchema
> {
  /** The client of Google Workspace that reads the organization's data. */
  readonly #workspaces: GoogleWorkspaceClient;

  /**
   * @param options The options Spine gives every import it constructs.
   * @param workspaces The client of Google Workspace that reads the
   *   organization's data.
   */
  constructor(
    options: EntityOptions<OrganizationId, typeof OrganizationImportSchema>,
    workspaces: GoogleWorkspaceClient,
  ) {
    super(options);
    this.#workspaces = workspaces;
  }

  /**
   * Reads the organization's Google Workspace, with the access its
   * organization administrator granted at Google, to prepare the import from
   * it.
   *
   * Preparing an import that was confirmed already is rejected with
   * `OrganizationAlreadyImported`, without reading. A Workspace Google did
   * not let the import read is rejected with
   * `OrganizationReadingFromGoogleWorkspaceFailed`.
   */
  @Assign
  @Throws(OrganizationAlreadyImported, OrganizationReadingFromGoogleWorkspaceFailed)
  async prepareOrganizationImportFromGoogleWorkspace(
    command: PrepareOrganizationImportFromGoogleWorkspace,
  ): Promise<GoogleWorkspaceRead> {
    if (this.state.confirmedBy !== undefined) {
      throw OrganizationAlreadyImported.create({ id: this.id });
    }
    let workspace: GoogleWorkspace;
    try {
      workspace = await this.#workspaces.read(command.accessToken);
    } catch (error) {
      if (error instanceof GoogleWorkspaceReadingError) {
        throw OrganizationReadingFromGoogleWorkspaceFailed.create({
          id: this.id,
          reason: error.reason,
        });
      }
      throw error;
    }
    return create(GoogleWorkspaceReadSchema, {
      id: this.id,
      preparedBy: command.preparedBy,
      workspace,
    });
  }

  /** Translates the Workspace the import read into the people and resources to import. */
  @Command
  translateGoogleWorkspace(event: GoogleWorkspaceRead): PrepareOrganizationImport {
    return create(PrepareOrganizationImportSchema, {
      id: this.id,
      preparedBy: event.preparedBy,
      organization:
        event.workspace === undefined
          ? undefined
          : GoogleWorkspaceTranslation.organization(event.workspace, this.id),
    });
  }

  /**
   * Prepares the import with the organization's people and resources, for the
   * organization administrator to look over.
   *
   * A preparation that arrives once the import was confirmed is rejected with
   * `OrganizationAlreadyImported`.
   */
  @Assign
  @Throws(OrganizationAlreadyImported)
  prepareOrganizationImport(command: PrepareOrganizationImport): OrganizationImportPrepared {
    if (this.state.confirmedBy !== undefined) {
      throw OrganizationAlreadyImported.create({ id: this.id });
    }
    const { preparedBy, organization } = command;
    this.update((state) => {
      state.preparedBy = preparedBy;
      state.organization = organization;
    });
    return create(OrganizationImportPreparedSchema, {
      id: this.id,
      preparedBy,
      organization,
      whenPrepared: Time.currentTime(),
    });
  }

  /**
   * Confirms the import as it was prepared, with what the organization
   * administrator chose.
   *
   * Confirming an import that was not prepared is rejected with
   * `OrganizationImportNotPrepared`, and one confirmed already with
   * `OrganizationAlreadyImported`.
   */
  @Assign
  @Throws(OrganizationImportNotPrepared, OrganizationAlreadyImported)
  confirmOrganizationImport(command: ConfirmOrganizationImport): OrganizationImportConfirmed {
    if (this.state.confirmedBy !== undefined) {
      throw OrganizationAlreadyImported.create({ id: this.id });
    }
    const { organization } = this.state;
    if (organization === undefined) {
      throw OrganizationImportNotPrepared.create({ id: this.id });
    }
    const { confirmedBy } = command;
    const prepared = new Set(
      organization.member.map(({ emailAddress }) => addressOf(emailAddress)),
    );
    const unknown = command.member.find((email) => !prepared.has(addressOf(email)));
    if (unknown !== undefined) {
      throw new Error(
        `The confirmation names ${unknown.value}, whom the preparation of the import does not hold.`,
      );
    }
    const resources = this.#chosen(organization, command);
    const included = new Set(command.member.map((email) => addressOf(email)));
    const members = organization.member
      .filter(({ emailAddress }) => included.has(addressOf(emailAddress)))
      .map(({ emailAddress, role }) =>
        create(OrganizationImport_MemberSchema, {
          emailAddress,
          role,
          status: OrganizationImport_Status.TO_IMPORT,
        }),
      );
    this.update((state) => {
      state.confirmedBy = confirmedBy;
      state.member = members;
      state.resource = resources;
    });
    return create(OrganizationImportConfirmedSchema, {
      id: this.id,
      member: members,
      resource: resources,
      confirmedBy,
    });
  }

  /**
   * Collects the resources the organization administrator chose to import,
   * each with the setting of its type: the one chosen at the confirmation, the
   * one the import suggested, or its own.
   */
  #chosen(
    organization: ImportedOrganization,
    choices: ConfirmOrganizationImport,
  ): OrganizationImport_Resource[] {
    const picked = new Map(choices.resource.map((choice) => [choice.id?.uuid ?? "", choice]));
    const types = new Map<string, ImportedOrganization_ResourceSetting | undefined>(
      organization.resourceType.map((type) => [type.name?.value ?? "", type.setting]),
    );
    for (const type of choices.resourceType) {
      const name = type.name?.value ?? "";
      if (!types.has(name)) {
        throw new Error(
          `The confirmation sets the type ${name}, which the preparation of the import does not offer.`,
        );
      }
      types.set(name, type.setting);
    }
    const candidates = new Set(organization.resource.map((resource) => resource.id?.uuid ?? ""));
    for (const id of picked.keys()) {
      if (!candidates.has(id)) {
        throw new Error(
          `The confirmation names the resource ${id}, which the preparation of the import does not hold.`,
        );
      }
    }
    const resources: OrganizationImport_Resource[] = [];
    for (const candidate of organization.resource) {
      const choice = picked.get(candidate.id?.uuid ?? "");
      if (choice === undefined) {
        continue;
      }
      if (choice.type.case === "imported" && !types.has(choice.type.value.value)) {
        throw new Error(
          `The confirmation imports the resource ${candidate.id?.uuid ?? ""} as the type ${choice.type.value.value}, which the preparation of the import does not offer.`,
        );
      }
      const setting =
        choice.type.case === "own"
          ? choice.type.value
          : choice.type.case === "imported"
            ? types.get(choice.type.value.value)
            : undefined;
      if (setting === undefined) {
        throw new Error(
          `The confirmation imports the resource ${candidate.id?.uuid ?? ""} with no setting.`,
        );
      }
      resources.push(
        create(OrganizationImport_ResourceSchema, {
          id: candidate.id,
          name: candidate.name,
          description: candidate.description.trim() === "" ? candidate.name : candidate.description,
          setting,
          manager: candidate.manager,
          status: OrganizationImport_Status.TO_IMPORT,
        }),
      );
    }
    return resources;
  }

  /** Registers every member at once. */
  @Command
  onOrganizationImportConfirmed(_event: OrganizationImportConfirmed): RegisterMember[] {
    const { confirmedBy } = this.state;
    return this.state.member
      .filter((member) => member.status === OrganizationImport_Status.TO_IMPORT)
      .map((member) =>
        create(RegisterMemberSchema, {
          id: { emailAddress: member.emailAddress },
          organization: this.id,
          role: member.role,
          registeredBy: confirmedBy,
          invoker: { case: "organizationImport", value: this.id },
        }),
      );
  }

  /**
   * Records that a member was imported, once their registration finished, and
   * that every member was imported or could not be, after the last of them.
   *
   * A registration delivered again records nothing, as the member is recorded
   * already.
   */
  @React
  onMemberRegistered(
    event: MemberRegistered,
  ): readonly [OrganizationMemberImported?, OrganizationMembersImportCompleted?] {
    return this.#memberImported(event.id?.emailAddress, event.person);
  }

  /** Records that a member was imported. */
  #memberImported(
    email: EmailAddress | undefined,
    person: PersonId | undefined,
  ): readonly [OrganizationMemberImported?, OrganizationMembersImportCompleted?] {
    const member = this.#memberToImport(email);
    if (member === undefined) {
      return [];
    }
    const draft = this.update((state) => {
      const changed = state.member[member];
      if (changed !== undefined) {
        changed.status = OrganizationImport_Status.IMPORTED;
        changed.person = person;
      }
    });
    const imported = create(OrganizationMemberImportedSchema, {
      id: this.id,
      emailAddress: draft.member[member]?.emailAddress,
      person,
    });
    return [imported, ...this.#afterMembers(draft)];
  }

  /** Finds the member yet to import under an email address. */
  #memberToImport(email: EmailAddress | undefined): number | undefined {
    const address = addressOf(email);
    const index = this.state.member.findIndex(
      (member) =>
        member.status === OrganizationImport_Status.TO_IMPORT &&
        addressOf(member.emailAddress) === address,
    );
    return index < 0 ? undefined : index;
  }

  /** Records that every member was imported or could not be, once the last of them was. */
  #afterMembers(state: OrganizationImport): readonly [OrganizationMembersImportCompleted?] {
    return state.member.some((member) => member.status === OrganizationImport_Status.TO_IMPORT)
      ? []
      : [create(OrganizationMembersImportCompletedSchema, { id: this.id })];
  }

  /**
   * Records that a member was imported, as they were a member already, and
   * that every member was imported or could not be, after the last of them.
   */
  @React
  onMemberAlreadyRegistered(
    rejection: MemberAlreadyRegistered,
  ): readonly [OrganizationMemberImported?, OrganizationMembersImportCompleted?] {
    return this.#memberImported(rejection.id?.emailAddress, rejection.person);
  }

  /**
   * Records that a person could not be imported, as they belong to another
   * organization, with the chosen resources they were to manage, and that every
   * member was imported or could not be, after the last of them.
   */
  @React
  onMemberRegistrationFailed(
    event: MemberRegistrationFailed,
  ): readonly [OrganizationMemberNotImported?, OrganizationMembersImportCompleted?] {
    const member = this.#memberToImport(event.id?.emailAddress);
    if (member === undefined) {
      return [];
    }
    const draft = this.update((state) => {
      const changed = state.member[member];
      if (changed !== undefined) {
        changed.status = OrganizationImport_Status.NOT_IMPORTED;
      }
    });
    const address = addressOf(draft.member[member]?.emailAddress);
    const managedResource = draft.resource.flatMap((resource) =>
      resource.id !== undefined &&
      resource.manager.some((manager) => addressOf(manager) === address)
        ? [resource.id]
        : [],
    );
    const notImported = create(OrganizationMemberNotImportedSchema, {
      id: this.id,
      emailAddress: draft.member[member]?.emailAddress,
      reason: MemberImportFailure.MEMBER_OF_OTHER_ORGANIZATION,
      managedResource,
    });
    return [notImported, ...this.#afterMembers(draft)];
  }

  /**
   * Registers every chosen resource at once, as every member was imported or could not be.
   *
   * A resource is managed by those of its managers who were imported, or by the
   * organization administrator who confirmed when none was.
   */
  @Command
  onOrganizationMembersImportCompleted(
    _event: OrganizationMembersImportCompleted,
  ): RegisterResource[] {
    const people = new Map<string, PersonId>();
    for (const member of this.state.member) {
      if (member.status === OrganizationImport_Status.IMPORTED && member.person !== undefined) {
        people.set(addressOf(member.emailAddress), member.person);
      }
    }
    const { confirmedBy } = this.state;
    return this.state.resource.flatMap((resource) => {
      const { id, name, description, setting } = resource;
      const policy = setting?.policy;
      if (
        resource.status !== OrganizationImport_Status.TO_IMPORT ||
        setting === undefined ||
        policy === undefined
      ) {
        return [];
      }
      const managers = new Map<string, PersonId>();
      for (const manager of resource.manager) {
        const person = people.get(addressOf(manager));
        if (person !== undefined) {
          managers.set(person.uuid, person);
        }
      }
      if (managers.size === 0 && confirmedBy !== undefined) {
        managers.set(confirmedBy.uuid, confirmedBy);
      }
      return [
        create(RegisterResourceSchema, {
          id,
          organization: this.id,
          name,
          description,
          category: setting.category,
          sensitivity: policy.sensitivity,
          manager: [...managers.values()],
          accessLevel: setting.accessLevel,
          maximumDuration: policy.maximumDuration,
          invoker: { case: "organizationImport", value: this.id },
        }),
      ];
    });
  }

  /**
   * Records that a resource was imported, once it was registered, and that
   * every resource was imported or could not be, after the last of them.
   */
  @React
  onResourceRegistered(
    event: ResourceRegistered,
  ): readonly [OrganizationResourceImported?, OrganizationResourcesImportCompleted?] {
    return this.#resourceImported(event.id?.uuid);
  }

  /** Records that a resource was imported. */
  #resourceImported(
    resource: string | undefined,
  ): readonly [OrganizationResourceImported?, OrganizationResourcesImportCompleted?] {
    const index = this.#resourceToImport(resource);
    if (index === undefined) {
      return [];
    }
    const draft = this.update((state) => {
      const changed = state.resource[index];
      if (changed !== undefined) {
        changed.status = OrganizationImport_Status.IMPORTED;
      }
    });
    const imported = create(OrganizationResourceImportedSchema, {
      id: this.id,
      resource: draft.resource[index]?.id,
    });
    return [imported, ...this.#afterResources(draft)];
  }

  /** Finds the resource yet to import. */
  #resourceToImport(resource: string | undefined): number | undefined {
    const index = this.state.resource.findIndex(
      (each) => each.status === OrganizationImport_Status.TO_IMPORT && each.id?.uuid === resource,
    );
    return index < 0 ? undefined : index;
  }

  /** Records that every resource was imported or could not be, once the last of them was. */
  #afterResources(state: OrganizationImport): readonly [OrganizationResourcesImportCompleted?] {
    return state.resource.some(
      (resource) => resource.status === OrganizationImport_Status.TO_IMPORT,
    )
      ? []
      : [create(OrganizationResourcesImportCompletedSchema, { id: this.id })];
  }

  /**
   * Records that a resource could not be imported, as another resource of the
   * organization has its name, or that it was imported, as it exists already,
   * and that every resource was imported or could not be, after the last of
   * them.
   */
  @React
  onResourceRegistrationFailed(
    event: ResourceRegistrationFailed,
  ): readonly [
    (OrganizationResourceImported | OrganizationResourceNotImported)?,
    OrganizationResourcesImportCompleted?,
  ] {
    if (event.reason === ResourceRegistrationFailure.RESOURCE_ALREADY_EXISTS) {
      return this.#resourceImported(event.id?.uuid);
    }
    const resource = this.#resourceToImport(event.id?.uuid);
    if (resource === undefined) {
      return [];
    }
    const draft = this.update((state) => {
      const changed = state.resource[resource];
      if (changed !== undefined) {
        changed.status = OrganizationImport_Status.NOT_IMPORTED;
      }
    });
    const notImported = create(OrganizationResourceNotImportedSchema, {
      id: this.id,
      resource: event.id,
      name: draft.resource[resource]?.name ?? "",
      reason: ResourceImportFailure.RESOURCE_NAME_ALREADY_USED,
    });
    return [notImported, ...this.#afterResources(draft)];
  }

  /**
   * Records that the organization was imported.
   */
  @React
  onOrganizationResourcesImportCompleted(
    _event: OrganizationResourcesImportCompleted,
  ): OrganizationImported | undefined {
    if (this.state.whenImported !== undefined) {
      return undefined;
    }
    const whenImported = Time.currentTime();
    this.update((state) => {
      state.whenImported = whenImported;
    });
    return create(OrganizationImportedSchema, {
      id: this.id,
      whenImported,
      importedBy: this.state.confirmedBy,
    });
  }
}

/** Normalizes an email address as the import compares it: trimmed, in lower case. */
function addressOf(email: EmailAddress | undefined): string {
  return (email?.value ?? "").trim().toLowerCase();
}
