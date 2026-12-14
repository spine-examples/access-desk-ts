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

import "../generated/spine-bootstrap.js";
import { create, type Message } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { anyIs, anyUnpack } from "@bufbuild/protobuf/wkt";
import type { EmailAddress, EventContext } from "@spine-event-engine/proto";
import {
  BoundedContext,
  CommandRouting,
  EventRouting,
  type BoundedContextBuilder,
  type StandSubscriptionRegistry,
} from "@spine-event-engine/server";
import {
  OrganizationCreatedSchema,
  MemberAddedSchema,
  ResourceAddedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import {
  ResourceClosedForRequestsSchema,
  ResourceDeletedSchema,
  ResourceOpenedForRequestsSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/events_pb.js";
import {
  ResourceRegisteredSchema,
  ResourceRegistrationFailedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_events_pb.js";
import { ResourceAlreadyExistsSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/rejections_pb.js";
import {
  MemberAlreadyAddedSchema,
  OrganizationResourceNameAlreadyUsedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/rejections_pb.js";
import { OrganizationSourceReadingFailedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections_pb.js";
import {
  ResolveMemberSchema,
  RegisterMemberSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_commands_pb.js";
import {
  MemberRegisteredSchema,
  MemberRegistrationFailedSchema,
  MemberRegistrationStartedSchema,
  MemberResolvedSchema,
  type MemberRegistered,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import {
  MemberAlreadyRegisteredSchema,
  MemberOfOtherOrganizationSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_rejections_pb.js";
import {
  OrganizationSourceReadSchema,
  OrganizationImportedSchema,
  OrganizationImportPreparationFailedSchema,
  OrganizationImportPreparationStartedSchema,
  OrganizationImportPreparedSchema,
  OrganizationImportConfirmedSchema,
  OrganizationMembersImportCompletedSchema,
  OrganizationMemberImportedSchema,
  OrganizationMemberNotImportedSchema,
  OrganizationResourceImportedSchema,
  OrganizationResourceNotImportedSchema,
  OrganizationResourcesImportCompletedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import {
  AccessExtensionRequestSubmissionFailedSchema,
  AccessExtensionRequestSubmittedSchema,
  AccessRequestApprovalFailedSchema,
  AccessRequestApprovalStartedSchema,
  AccessRequestApprovedSchema,
  AccessRequestCanceledSchema,
  AccessRequestDeniedSchema,
  AccessRequestSubmissionFailedSchema,
  AccessRequestSubmittedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import type {
  AccessGrantId,
  AccessRequestId,
  AuditEntryId,
  ResourceId,
} from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import {
  AccessGrantCreatedSchema,
  AccessGrantExtendedSchema,
  AccessGrantRevokedSchema,
  RequestedAccessCheckedSchema,
  RequestedExtensionCheckedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/events_pb.js";
import {
  CheckRequestedAccessSchema,
  CheckRequestedExtensionSchema,
  CreateAccessGrantSchema,
  ExtendAccessGrantSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/commands_pb.js";
import { AccessGrantNotActiveSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/rejections_pb.js";
import {
  AccessAlreadyHeldSchema,
  RequestedDurationTooLongSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import {
  MembershipIdSchema,
  type MembershipId,
  type OrganizationId,
  type PersonId,
} from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { OrganizationAggregate } from "./organization/organization-aggregate.js";
import { OrganizationViewProjection } from "./organization/organization-view-projection.js";
import { MemberRegistrationProcessManager } from "./organization/member-registration-process.js";
import { OrganizationImportProcessManager } from "./organization/import/organization-import-process.js";
import { OrganizationSourceReading } from "./organization/import/organization-source-reading.js";
import type { OrganizationSourceReader } from "./organization/import/organization-source-reader.js";
import type { Memberships } from "./organization/memberships.js";
import { ResourceAggregate } from "./resource/resource-aggregate.js";
import { ResourceCatalogProjection } from "./resource/resource-catalog-projection.js";
import { ResourceRegistrationProcessManager } from "./resource/resource-registration-process.js";
import { AccessRequestProcessManager } from "./access/request/access-request-process.js";
import { AccessRequestViewProjection } from "./access/request/access-request-view-projection.js";
import { AccessDecisionAssignmentProjection } from "./access/request/access-decision-assignment-projection.js";
import { ResourceAccessAggregate } from "./access/grant/resource-access-aggregate.js";
import { AccessGrantViewProjection } from "./access/grant/access-grant-view-projection.js";
import { AuditEntryIds } from "./audit/audit-entry-ids.js";
import { AuditEntryProjection } from "./audit/audit-entry-projection.js";

/** The settings the Resources context is assembled with. */
export interface ResourcesContextOptions {
  /** The memberships, which an organization claims for the people it registers. */
  readonly memberships: Memberships;
  /** The readers of the outside systems organizations are imported from. */
  readonly organizationSourceReaders: readonly OrganizationSourceReader[];
  /** The store of the subscriptions to the context. */
  readonly subscriptions?: StandSubscriptionRegistry;
}

/**
 * The Resources bounded context.
 *
 * It is multitenant, and each organization is a separate tenant. So
 * `CreateOrganization` is given in the tenant of the organization it creates.
 * Spine takes an organization's commands only once the organization is kept in
 * the application's tenant index.
 */
export const ResourcesContext = {
  /**
   * Declares the context, for an application to build.
   *
   * @param options The settings to assemble the context with.
   * @returns The declaration of the Resources bounded context.
   */
  create(options: ResourcesContextOptions): BoundedContextBuilder {
    /**
     * Finds the request an event from a person's access answers.
     *
     * That is the request that asked for a check when it was submitted, or for a
     * grant when it was approved.
     */
    const requestOf = (answer: {
      readonly request?: AccessRequestId | undefined;
    }): AccessRequestId[] => (answer.request === undefined ? [] : [answer.request]);
    /** The commands a request gives to a person's access to a resource. */
    const askedByRequest = [
      CheckRequestedAccessSchema,
      CheckRequestedExtensionSchema,
      CreateAccessGrantSchema,
      ExtendAccessGrantSchema,
    ] as const;
    /**
     * Finds the request whose command a person's access rejected.
     *
     * A rejection of anything else, such as a revocation, belongs to no request.
     */
    const requestRejected = (context: EventContext): AccessRequestId[] => {
      const rejected = context.rejection?.command?.message;
      const asked =
        rejected === undefined
          ? undefined
          : askedByRequest.find((schema) => anyIs(rejected, schema));
      return rejected === undefined || asked === undefined
        ? []
        : requestOf(anyUnpack(rejected, asked) ?? {});
    };
    /** Finds the grant an event is about. */
    const grantOf = (event: { readonly id?: AccessGrantId | undefined }): AccessGrantId[] =>
      event.id === undefined ? [] : [event.id];
    /**
     * Finds the registration of a person as a member, by their email address.
     *
     * The address is trimmed and taken in lower case, so the person under it is registered once
     * however it is written.
     */
    const registrationOf = (address: EmailAddress | undefined): MembershipId =>
      create(MembershipIdSchema, {
        emailAddress: { value: (address?.value ?? "").trim().toLowerCase() },
      });
    const memberRegistrationCommands = CommandRouting.create<MembershipId>()
      .route(RegisterMemberSchema, (command) => registrationOf(command.id?.emailAddress))
      .route(ResolveMemberSchema, (command) => registrationOf(command.id?.emailAddress));
    const memberRegistrationEvents = EventRouting.create<MembershipId>()
      .route(MemberAddedSchema, (event) => [registrationOf(event.emailAddress)])
      .route(MemberAlreadyAddedSchema, (rejection) => [registrationOf(rejection.emailAddress)])
      .route(MemberOfOtherOrganizationSchema, (rejection) => [
        registrationOf(rejection.id?.emailAddress),
      ]);
    /** Finds the import that asked to register a member or a resource, when one did. */
    const askingImport = (invoker: MemberRegistered["invoker"]): OrganizationId[] =>
      invoker.case === "organizationImport" ? [invoker.value] : [];
    const importRouting = EventRouting.create<OrganizationId>()
      .route(OrganizationImportPreparationStartedSchema, (event) =>
        event.id === undefined ? [] : [event.id],
      )
      .route(OrganizationSourceReadSchema, (event) => (event.id === undefined ? [] : [event.id]))
      .route(OrganizationSourceReadingFailedSchema, (rejection) =>
        rejection.id === undefined ? [] : [rejection.id],
      )
      .route(MemberRegisteredSchema, (event) => askingImport(event.invoker))
      .route(MemberAlreadyRegisteredSchema, (rejection) => askingImport(rejection.invoker))
      .route(MemberRegistrationFailedSchema, (event) => askingImport(event.invoker))
      .route(ResourceRegisteredSchema, (event) => askingImport(event.invoker))
      .route(ResourceRegistrationFailedSchema, (event) => askingImport(event.invoker))
      .route(OrganizationResourcesImportCompletedSchema, (event) =>
        event.id === undefined ? [] : [event.id],
      );
    const resourceRegistrationProcmanRouting = EventRouting.create<ResourceId>()
      .route(ResourceAddedSchema, (event) =>
        event.resourceId === undefined ? [] : [event.resourceId],
      )
      .route(ResourceAlreadyExistsSchema, (rejection) =>
        rejection.id === undefined ? [] : [rejection.id],
      )
      .route(OrganizationResourceNameAlreadyUsedSchema, (rejection) =>
        rejection.resourceId === undefined ? [] : [rejection.resourceId],
      )
      .route(ResourceDeletedSchema, (event) => (event.id === undefined ? [] : [event.id]));
    const decisionRouting = EventRouting.create<PersonId>()
      .route(AccessRequestSubmittedSchema, (event) => event.manager)
      .route(AccessExtensionRequestSubmittedSchema, (event) => event.manager)
      .route(AccessRequestApprovedSchema, (event) => event.manager)
      .route(AccessRequestApprovalFailedSchema, (event) => event.manager)
      .route(AccessRequestDeniedSchema, (event) => event.manager)
      .route(AccessRequestCanceledSchema, (event) => event.manager)
      .route(AccessGrantRevokedSchema, (event) => event.manager);
    const requestRouting = EventRouting.create<AccessRequestId>()
      .route(RequestedAccessCheckedSchema, (event) => requestOf(event))
      .route(RequestedExtensionCheckedSchema, (event) => requestOf(event))
      .route(AccessGrantCreatedSchema, (event) => requestOf(event))
      .route(AccessGrantExtendedSchema, (event) => requestOf(event))
      .route(AccessAlreadyHeldSchema, (_rejection, context) => requestRejected(context))
      .route(AccessGrantNotActiveSchema, (_rejection, context) => requestRejected(context))
      .route(RequestedDurationTooLongSchema, (_rejection, context) => requestRejected(context));
    const grantViewRouting = EventRouting.create<AccessGrantId>()
      .route(AccessGrantCreatedSchema, (event) => grantOf(event))
      .route(AccessGrantExtendedSchema, (event) => grantOf(event))
      .route(AccessGrantRevokedSchema, (event) => grantOf(event));
    /** The events the organization's audit trail records. */
    const auditTrailEvents = [
      OrganizationCreatedSchema,
      MemberRegistrationStartedSchema,
      MemberResolvedSchema,
      MemberAddedSchema,
      MemberRegisteredSchema,
      MemberRegistrationFailedSchema,
      ResourceRegisteredSchema,
      ResourceRegistrationFailedSchema,
      OrganizationImportPreparedSchema,
      OrganizationImportPreparationFailedSchema,
      OrganizationImportConfirmedSchema,
      OrganizationMemberImportedSchema,
      OrganizationMemberNotImportedSchema,
      OrganizationMembersImportCompletedSchema,
      OrganizationResourceImportedSchema,
      OrganizationResourceNotImportedSchema,
      OrganizationResourcesImportCompletedSchema,
      OrganizationImportedSchema,
      ResourceOpenedForRequestsSchema,
      ResourceClosedForRequestsSchema,
      AccessRequestSubmittedSchema,
      AccessExtensionRequestSubmittedSchema,
      AccessRequestSubmissionFailedSchema,
      AccessExtensionRequestSubmissionFailedSchema,
      AccessRequestApprovalStartedSchema,
      AccessRequestApprovedSchema,
      AccessRequestApprovalFailedSchema,
      AccessRequestDeniedSchema,
      AccessRequestCanceledSchema,
      AccessGrantCreatedSchema,
      AccessGrantExtendedSchema,
      AccessGrantRevokedSchema,
    ] as const;

    /** Finds the entry of the audit trail an action makes. */
    const entryOf = (kind: GenMessage<Message>, context: EventContext): AuditEntryId[] => {
      const { producerId: producer, version } = context;
      if (producer === undefined || version === undefined) {
        console.error(
          `The audit trail left out a ${kind.typeName}, because the event does not say what changed.`,
          context,
        );
        return [];
      }
      return [AuditEntryIds.of(producer, version, kind)];
    };
    const auditTrailRouting = EventRouting.create<AuditEntryId>();
    for (const event of auditTrailEvents) {
      auditTrailRouting.route(event, (_event, context) => entryOf(event, context));
    }
    const context = BoundedContext.multiTenant("Resources")
      .add(OrganizationAggregate)
      .add(OrganizationViewProjection)
      .add(MemberRegistrationProcessManager, {
        commandRouting: memberRegistrationCommands,
        eventRouting: memberRegistrationEvents,
        onCreate: (entity) => new MemberRegistrationProcessManager(entity, options.memberships),
      })
      .add(OrganizationImportProcessManager, { eventRouting: importRouting })
      .addAssignee(new OrganizationSourceReading(options.organizationSourceReaders))
      .add(ResourceRegistrationProcessManager, { eventRouting: resourceRegistrationProcmanRouting })
      .add(ResourceAggregate)
      .add(ResourceCatalogProjection)
      .add(AccessRequestProcessManager, { eventRouting: requestRouting })
      .add(AccessRequestViewProjection)
      .add(AccessDecisionAssignmentProjection, { eventRouting: decisionRouting })
      .add(ResourceAccessAggregate)
      .add(AccessGrantViewProjection, { eventRouting: grantViewRouting })
      .add(AuditEntryProjection, { eventRouting: auditTrailRouting });
    if (options.subscriptions !== undefined) {
      context.withSubscriptionRegistry(options.subscriptions);
    }
    return context;
  },
};
