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
import { Assign, Command, ProcessManager, React } from "@spine-event-engine/server";
import {
  AddResourceSchema,
  type AddResource,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import {
  CreateResourceSchema,
  type CreateResource,
  DeleteResourceSchema,
  type DeleteResource,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/commands_pb.js";
import { type RegisterResource } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_commands_pb.js";
import { type ResourceAdded } from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import { type OrganizationResourceNameAlreadyUsed } from "@access-desk/resources-model/generated/accessdesk/resources/organization/rejections_pb.js";
import {
  ResourceRegistrationRequestedSchema,
  type ResourceRegistrationRequested,
  ResourceRegisteredSchema,
  type ResourceRegistered,
  ResourceRegistrationFailedSchema,
  type ResourceRegistrationFailed,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_events_pb.js";
import {
  type ResourceCreated,
  type ResourceDeleted,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/events_pb.js";
import { type ResourceId } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { ResourceRegistrationSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_pb.js";
import { type ResourceAlreadyExists } from "@access-desk/resources-model/generated/accessdesk/resources/resource/rejections_pb.js";
import { ResourceRegistrationFailure } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/**
 * The registration of a new resource in an organization, step by step:
 *
 * 1. An organization administrator or the import requests the resource, and
 *    the request is remembered here.
 * 2. The resource is created with the requested policy.
 * 3. The created resource is recorded among the organization's resources; the
 *    organization rejects the recording when the name is already used.
 * 4. If recording is rejected because the name is taken, the created resource is
 *    deleted, undoing the half-completed registration.
 * 5. The process emits a registration result after recording or deletion. A
 *    resource registered again is rejected by the resource, as it exists
 *    already, and the process records that as the reason.
 */
export class ResourceRegistrationProcessManager extends ProcessManager<
  ResourceId,
  typeof ResourceRegistrationSchema
> {
  /**
   * Remembers a registration request and starts the process.
   */
  @Assign
  onRegisterResource(command: RegisterResource): ResourceRegistrationRequested {
    this.update((draft) => {
      Object.assign(
        draft,
        create(ResourceRegistrationSchema, {
          id: this.id,
          organization: command.organization,
          name: command.name,
          description: command.description,
          category: command.category,
          sensitivity: command.sensitivity,
          manager: command.manager,
          accessLevel: command.accessLevel,
          maximumDuration: command.maximumDuration,
          invoker: command.invoker,
        }),
      );
    });
    return create(ResourceRegistrationRequestedSchema, { id: this.id });
  }

  /**
   * Creates the resource with the requested policy once registration starts.
   */
  @Command
  onResourceRegistrationRequested(_event: ResourceRegistrationRequested): CreateResource {
    const state = this.state;
    return create(CreateResourceSchema, {
      id: this.id,
      name: state.name,
      description: state.description,
      category: state.category,
      sensitivity: state.sensitivity,
      manager: state.manager,
      accessLevel: state.accessLevel,
      maximumDuration: state.maximumDuration,
    });
  }

  /**
   * Records the created resource in its organization, carrying its display name.
   */
  @Command
  onResourceCreated(event: ResourceCreated): AddResource {
    return create(AddResourceSchema, {
      id: this.state.organization,
      resourceId: event.id ?? this.id,
      name: this.state.name,
    });
  }

  /**
   * Compensates a rejected organization recording by deleting the created resource.
   */
  @Command
  onOrganizationResourceNameAlreadyUsed(
    _rejection: OrganizationResourceNameAlreadyUsed,
  ): DeleteResource {
    return create(DeleteResourceSchema, { id: this.id });
  }

  /**
   * Announces failed registration, as the resource exists already.
   */
  @React
  onResourceAlreadyExists(_rejection: ResourceAlreadyExists): ResourceRegistrationFailed {
    const { organization, invoker } = this.state;
    return create(ResourceRegistrationFailedSchema, {
      id: this.id,
      organization,
      reason: ResourceRegistrationFailure.RESOURCE_ALREADY_EXISTS,
      invoker,
    });
  }

  /**
   * Announces successful registration once the resource belongs to the organization.
   */
  @React
  onResourceAdded(_event: ResourceAdded): ResourceRegistered {
    const { organization, invoker } = this.state;
    return create(ResourceRegisteredSchema, {
      id: this.id,
      organization,
      invoker,
    });
  }

  /**
   * Announces failed registration after the unrecorded resource is deleted.
   */
  @React
  onResourceDeleted(_event: ResourceDeleted): ResourceRegistrationFailed {
    const { organization, invoker } = this.state;
    return create(ResourceRegistrationFailedSchema, {
      id: this.id,
      organization,
      reason: ResourceRegistrationFailure.NAME_ALREADY_USED,
      invoker,
    });
  }
}
