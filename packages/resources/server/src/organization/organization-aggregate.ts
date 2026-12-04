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
import { Aggregate, Assign, Throws } from "@spine-event-engine/server";
import { ResourceIdSchema } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import {
  PersonIdSchema,
  type OrganizationId,
} from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { equals } from "../proto/equals.js";
import {
  type AddMember,
  type AddResource,
  type CreateOrganization,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import {
  OrganizationCreatedSchema,
  MemberAddedSchema,
  ResourceAddedSchema,
  type OrganizationCreated,
  type MemberAdded,
  type ResourceAdded,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import { OrganizationSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import {
  OrganizationMemberSchema,
  OrganizationResourceSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import {
  MemberAlreadyAdded,
  OrganizationAlreadyExists,
  OrganizationResourceNameAlreadyUsed,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/rejections.js";

/**
 * One organization - the boundary that owns resources and members and within
 * which access to those resources is granted.
 */
export class OrganizationAggregate extends Aggregate<OrganizationId, typeof OrganizationSchema> {
  /**
   * Brings the organization into existence, rejecting a second creation.
   */
  @Assign
  @Throws(OrganizationAlreadyExists)
  createOrganization(command: CreateOrganization): OrganizationCreated {
    if (this.state.name !== "") {
      throw OrganizationAlreadyExists.create({ id: this.id });
    }
    this.update((draft) => {
      draft.id = this.id;
      draft.name = command.name;
    });
    return create(OrganizationCreatedSchema, { id: this.id, name: command.name });
  }

  /**
   * Makes a person a member of the organization.
   *
   * Adding a person the organization lists already is rejected with
   * `MemberAlreadyAdded`. Adding a person to an organization not created yet
   * fails with an error.
   */
  @Assign
  @Throws(MemberAlreadyAdded)
  addMember(command: AddMember): MemberAdded {
    const person = command.person;
    if (person === undefined) {
      throw new Error("`AddMember` names no person.");
    }
    if (this.state.name === "") {
      throw new Error(
        `\`AddMember\` adds a person to organization ${this.id.value}, which is not created yet.`,
      );
    }
    if (this.state.membership.some((item) => equals(PersonIdSchema, item.person, person))) {
      throw MemberAlreadyAdded.create({
        id: this.id,
        person,
        emailAddress: command.emailAddress,
      });
    }
    const role = command.role;
    this.update((draft) => {
      draft.membership = [
        ...draft.membership,
        create(OrganizationMemberSchema, { person, emailAddress: command.emailAddress, role }),
      ];
    });
    return create(MemberAddedSchema, {
      id: this.id,
      person,
      emailAddress: command.emailAddress,
      role,
      addedBy: command.addedBy,
    });
  }

  /**
   * Records a resource in this organization when its name is still available.
   */
  @Assign
  @Throws(OrganizationResourceNameAlreadyUsed)
  addResource(command: AddResource): ResourceAdded {
    const resourceId = command.resourceId;
    if (resourceId === undefined) {
      throw new Error("`AddResource` names no resource.");
    }
    const existing = this.state.resource.find((reserved) =>
      equals(ResourceIdSchema, reserved.id, resourceId),
    );
    if (existing === undefined) {
      const requestedName = this.#normalizeName(command.name);
      const nameTaken = this.state.resource.some(
        (reserved) => this.#normalizeName(reserved.name) === requestedName,
      );
      if (nameTaken) {
        throw OrganizationResourceNameAlreadyUsed.create({ resourceId, name: command.name });
      }
      this.update((draft) => {
        draft.resource = [
          ...draft.resource,
          create(OrganizationResourceSchema, { id: resourceId, name: command.name }),
        ];
      });
    }
    return create(ResourceAddedSchema, {
      id: this.id,
      resourceId,
      name: command.name,
    });
  }

  /** Normalizes a resource name for case-insensitive within-organization comparison. */
  #normalizeName(name: string): string {
    return name.trim().toLowerCase();
  }
}
