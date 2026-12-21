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

import { create, equals, isMessage, type Message, type MessageShape } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import type { Any } from "@bufbuild/protobuf/wkt";
import type { AuthenticatedPrincipal, IncomingRequest } from "@spine-event-engine/auth";
import { AnyPacker, TypeUrl } from "@spine-event-engine/core";
import {
  CommandIdSchema,
  OriginSchema,
  TenantIdSchema,
  type ActorContext,
  type Origin,
} from "@spine-event-engine/proto";
import {
  CompositeFilter_CompositeOperator,
  Filter_Operator,
  type Target,
} from "@spine-event-engine/proto/client";
import { AccessGrantViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { RevokeAccessGrantSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/commands_pb.js";
import { AccessGrantRevokedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/events_pb.js";
import {
  AccessGrantNotActiveSchema,
  NotResourceManagerSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/rejections_pb.js";
import {
  AccessDecisionAssignmentSchema,
  AccessRequestViewSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import {
  ApproveAccessRequestSchema,
  CancelAccessRequestSchema,
  DenyAccessRequestSchema,
  SubmitAccessExtensionRequestSchema,
  SubmitAccessRequestSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import {
  AccessExtensionRequestSubmissionStartedSchema,
  AccessRequestCanceledSchema,
  AccessRequestDeniedSchema,
  AccessRequestSubmissionStartedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import {
  AccessLevelNotOfferedSchema,
  NotAnEligibleManagerSchema,
  RequestAlreadyDecidedSchema,
  RequestAlreadyPendingSchema,
  ResourceNotOpenForRequestsSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import { AuditEntrySchema } from "@access-desk/resources-model/generated/accessdesk/resources/audit/audit_entry_pb.js";
import { CreateOrganizationSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import { OrganizationCreatedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import { OrganizationViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import { OrganizationAlreadyExistsSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/rejections_pb.js";
import { RegisterMemberSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_commands_pb.js";
import {
  MemberRegisteredSchema,
  MemberRegistrationFailedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import { MemberAlreadyRegisteredSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_rejections_pb.js";
import {
  ConfirmOrganizationImportSchema,
  PrepareOrganizationImportSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import { OrganizationImportPreparationFailedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import { OrganizationAlreadyImportedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections_pb.js";
import { OrganizationImportSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/organization_import_pb.js";
import {
  CloseResourceForRequestsSchema,
  OpenResourceForRequestsSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/commands_pb.js";
import { ResourceCatalogItemSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { RegisterResourceSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_commands_pb.js";
import type { OrganizationMember } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { EmailAddressSchema, type EmailAddress } from "@spine-event-engine/proto";
import {
  OrganizationIdSchema,
  PersonIdSchema,
  type OrganizationId,
  type PersonId,
} from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  ResourceIdSchema,
  type ResourceId,
} from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";
import { TenantRegisteredSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/events_pb.js";
import {
  TenantAlreadyRegisteredSchema,
  TenantDatabaseMissingSchema,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/rejections_pb.js";
import type { AccessDesk } from "./access-desk.js";

/** The person signed in, as the session says. */
interface Signed {
  /** The signed-in person. */
  readonly person: PersonId;
  /** The email address the person is registered under, in lower case. */
  readonly email: EmailAddress;
  /** The person's display name. */
  readonly name: string;
}

/** A signed-in person, in the organization they belong to. */
interface Asking extends Signed {
  /** The organization the person belongs to. */
  readonly organization: OrganizationId;
  /** The person's membership in that organization. */
  readonly member: OrganizationMember;
  /** Whether the person administers the organization. */
  readonly administrator: boolean;
}

/** Whether somebody may give one kind of command. */
interface CommandRule<Who> {
  /** The kind of command. */
  readonly schema: GenMessage<Message>;
  /** Decides whether somebody may give the command. */
  readonly allows: (command: Message, who: Who, desk: AccessDesk) => boolean | Promise<boolean>;
}

function rule<Who, Schema extends GenMessage<Message>>(
  schema: Schema,
  allows: (command: MessageShape<Schema>, who: Who, desk: AccessDesk) => boolean | Promise<boolean>,
): CommandRule<Who> {
  return { schema, allows: (command, who, desk) => allows(command as never, who, desk) };
}

/**
 * The commands a member may give in their organization, each with its
 * condition.
 *
 * A command must name the signed-in person as the one acting, and the
 * organization they belong to. Finer rules, such as which manager decides
 * which request, stay in the domain.
 */
const MEMBER_COMMANDS: readonly CommandRule<Asking>[] = [
  rule(
    SubmitAccessRequestSchema,
    (command, asking: Asking) => command.requester?.uuid === asking.person.uuid,
  ),
  rule(
    SubmitAccessExtensionRequestSchema,
    (command, asking: Asking) => command.requester?.uuid === asking.person.uuid,
  ),
  rule(CancelAccessRequestSchema, (command, asking: Asking, desk) =>
    command.id === undefined
      ? false
      : desk.requested(asking.organization, asking.person, command.id),
  ),
  rule(
    ApproveAccessRequestSchema,
    (command, asking: Asking) => command.manager?.uuid === asking.person.uuid,
  ),
  rule(
    DenyAccessRequestSchema,
    (command, asking: Asking) => command.manager?.uuid === asking.person.uuid,
  ),
  rule(
    RevokeAccessGrantSchema,
    (command, asking: Asking) => command.manager?.uuid === asking.person.uuid,
  ),
  rule(OpenResourceForRequestsSchema, managesOrAdministers),
  rule(CloseResourceForRequestsSchema, managesOrAdministers),
  rule(
    RegisterResourceSchema,
    (command, asking: Asking) =>
      asking.administrator &&
      command.organization?.value === asking.organization.value &&
      command.invoker.case === undefined,
  ),
  rule(
    RegisterMemberSchema,
    (command, asking: Asking) =>
      asking.administrator &&
      command.organization?.value === asking.organization.value &&
      command.registeredBy?.uuid === asking.person.uuid &&
      command.invoker.case === undefined,
  ),
  rule(
    PrepareOrganizationImportSchema,
    (command, asking: Asking) =>
      asking.administrator &&
      command.id?.value === asking.organization.value &&
      command.preparedBy?.uuid === asking.person.uuid &&
      command.source?.kind.case !== undefined,
  ),
  rule(
    ConfirmOrganizationImportSchema,
    (command, asking: Asking) =>
      asking.administrator &&
      command.id?.value === asking.organization.value &&
      command.confirmedBy?.uuid === asking.person.uuid,
  ),
];

function managesOrAdministers(
  command: { readonly id?: ResourceId | undefined },
  asking: Asking,
  desk: AccessDesk,
): boolean | Promise<boolean> {
  return (
    command.id !== undefined &&
    (asking.administrator || desk.manages(asking.organization, asking.person, command.id))
  );
}

/**
 * The filter of a query that has exactly one, of the form `column = value`.
 *
 * A query by identifiers, or with several filters or none, has no such filter.
 */
function onlyCondition(
  target: Target,
): { readonly column: string; readonly value: Any } | undefined {
  if (target.criterion.case !== "filters") {
    return undefined;
  }
  const { idFilter, filter: composites } = target.criterion.value;
  const [composite] = composites;
  const [only] = composite?.filter ?? [];
  const [column] = only?.fieldPath?.fieldName ?? [];
  if (
    (idFilter?.id.length ?? 0) > 0 ||
    composites.length !== 1 ||
    composite === undefined ||
    composite.compositeFilter.length > 0 ||
    composite.filter.length !== 1 ||
    only?.value === undefined ||
    only.operator !== Filter_Operator.EQUAL ||
    only.fieldPath?.fieldName.length !== 1 ||
    column === undefined
  ) {
    return undefined;
  }
  return { column, value: only.value };
}

/**
 * Whether a query is filtered to the person's records, such as the
 * requests they made or the grants they hold.
 */
function asksForOwn(target: Target, column: string, person: PersonId): boolean {
  const condition = onlyCondition(target);
  return (
    condition?.column === column &&
    AnyPacker.tryUnpack(condition.value, PersonIdSchema)?.uuid === person.uuid
  );
}

/** Whether a query is filtered to one resource, and the person manages that resource. */
function asksForManaged(
  target: Target,
  asking: Asking,
  desk: AccessDesk,
): boolean | Promise<boolean> {
  const condition = onlyCondition(target);
  const resource =
    condition?.column === "resource"
      ? AnyPacker.tryUnpack(condition.value, ResourceIdSchema)
      : undefined;
  return (
    resource !== undefined &&
    resource.uuid !== "" &&
    desk.manages(asking.organization, asking.person, resource)
  );
}

/** Whether a query asks only for the record kept under the person's identifier. */
function asksForOwnById(target: Target, person: PersonId): boolean {
  if (target.criterion.case !== "filters") {
    return false;
  }
  const { idFilter, filter: conditions } = target.criterion.value;
  const [id, ...others] = idFilter?.id ?? [];
  return (
    conditions.length === 0 &&
    id !== undefined &&
    others.length === 0 &&
    AnyPacker.tryUnpack(id, PersonIdSchema)?.uuid === person.uuid
  );
}

/** Whether a member may read or watch what a query asks for. */
type ReadRule = (target: Target, asking: Asking, desk: AccessDesk) => boolean | Promise<boolean>;

/**
 * The read models a member may read and watch in their organization.
 *
 * Every member sees the organization and its catalog of resources. The rest a
 * person sees only where it concerns them:
 *
 * - the requests they made, and those for a resource they manage;
 * - the grants they hold, and those to a resource they manage;
 * - their queue of requests to decide;
 * - the audit trail of a resource they manage.
 *
 * So a query for requests, grants, or audit trail must filter by the person or by
 * the resource. An organization administrator sees the audit trail of the whole
 * organization, and need not filter it. Only an organization administrator sees
 * the import of the organization. The decision queue is asked for by its
 * identifier, which is the manager's identifier. Anything not listed here
 * cannot be read.
 */
const MEMBER_READS: ReadonlyMap<string, ReadRule> = new Map<string, ReadRule>([
  [TypeUrl.from(OrganizationViewSchema), () => true],
  [TypeUrl.from(ResourceCatalogItemSchema), () => true],
  [
    TypeUrl.from(AccessRequestViewSchema),
    (target, asking, desk) =>
      asksForOwn(target, "requester", asking.person) || asksForManaged(target, asking, desk),
  ],
  [
    TypeUrl.from(AccessGrantViewSchema),
    (target, asking, desk) =>
      asksForOwn(target, "grantee", asking.person) || asksForManaged(target, asking, desk),
  ],
  [
    TypeUrl.from(AccessDecisionAssignmentSchema),
    (target, asking) => asksForOwnById(target, asking.person),
  ],
  [
    TypeUrl.from(AuditEntrySchema),
    (target, asking, desk) => asking.administrator || asksForManaged(target, asking, desk),
  ],
  [TypeUrl.from(OrganizationImportSchema), (_target, asking) => asking.administrator],
]);

/**
 * The events an organization administrator may watch in their organization.
 *
 * They tell that the preparation of its import was rejected or failed.
 */
const ADMINISTRATOR_EVENTS: ReadonlySet<string> = new Set(
  [OrganizationImportPreparationFailedSchema, OrganizationAlreadyImportedSchema].map((schema) =>
    TypeUrl.from(schema),
  ),
);

/**
 * The events that carry the reason a manager gave for denying a request or revoking a grant.
 *
 * A manager learns the reason, an ordinary member does not. So these events
 * are watched only as the outcome of the denial or the revocation the person
 * sent, which happens only when they manage the resource: a command of
 * anybody else ends in a rejection. They are read or watched no other way:
 * not as the outcome of another command, not by any condition, and not all of
 * a kind. The read models a member sees keep no reason, and the audit trail
 * that does stays with the managers of the resource and the organization
 * administrators.
 */
const REASONED_EVENTS: ReadonlySet<string> = new Set(
  [AccessRequestDeniedSchema, AccessGrantRevokedSchema].map((schema) => TypeUrl.from(schema)),
);

/**
 * The outcomes of the commands a member sends, by the type of the command.
 *
 * An outcome is an event or a rejection the command itself causes. A member
 * watches the outcome of a command they sent to learn how it ended.
 */
const MEMBER_OUTCOMES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  outcomesOf(
    SubmitAccessRequestSchema,
    AccessRequestSubmissionStartedSchema,
    ResourceNotOpenForRequestsSchema,
    AccessLevelNotOfferedSchema,
    RequestAlreadyPendingSchema,
  ),
  outcomesOf(
    SubmitAccessExtensionRequestSchema,
    AccessExtensionRequestSubmissionStartedSchema,
    ResourceNotOpenForRequestsSchema,
    RequestAlreadyPendingSchema,
  ),
  outcomesOf(CancelAccessRequestSchema, AccessRequestCanceledSchema, RequestAlreadyDecidedSchema),
  outcomesOf(
    DenyAccessRequestSchema,
    AccessRequestDeniedSchema,
    RequestAlreadyDecidedSchema,
    NotAnEligibleManagerSchema,
  ),
  outcomesOf(
    RevokeAccessGrantSchema,
    AccessGrantRevokedSchema,
    NotResourceManagerSchema,
    AccessGrantNotActiveSchema,
  ),
]);

/** Pairs the type of a command with the types of its outcomes. */
function outcomesOf(
  command: GenMessage<Message>,
  ...outcomes: readonly GenMessage<Message>[]
): [string, ReadonlySet<string>] {
  return [TypeUrl.from(command), new Set(outcomes.map((outcome) => TypeUrl.from(outcome)))];
}

/**
 * Whether a member may read or watch what a request asks for.
 *
 * The events that carry a manager's reason are never read, whatever else allows them:
 * a manager watches one only as the outcome of their own decision.
 */
function mayRead(target: Target, asking: Asking, desk: AccessDesk): boolean | Promise<boolean> {
  if (REASONED_EVENTS.has(target.type)) {
    return false;
  }
  return MEMBER_READS.get(target.type)?.(target, asking, desk) ?? false;
}

/**
 * Whether a target asks only for an outcome of one command the person sent.
 *
 * Its one condition names the command as the event's direct origin. The
 * origin and the subscription both name the person as the actor and their
 * organization as the tenant.
 */
function watchesOwnOutcome(target: Target, context: ActorContext, asking: Asking): boolean {
  const origin = onlyOrigin(target);
  const command = origin?.message;
  const id =
    command?.id === undefined ? undefined : AnyPacker.tryUnpack(command.id, CommandIdSchema);
  const tenant = create(TenantIdSchema, {
    kind: { case: "value", value: asking.organization.value },
  });
  return (
    origin !== undefined &&
    command !== undefined &&
    id !== undefined &&
    id.uuid.trim() !== "" &&
    (MEMBER_OUTCOMES.get(command.typeUrl)?.has(target.type) ?? false) &&
    origin.actorContext?.actor?.value === asking.person.uuid &&
    context.actor?.value === asking.person.uuid &&
    origin.actorContext.tenantId !== undefined &&
    context.tenantId !== undefined &&
    equals(TenantIdSchema, origin.actorContext.tenantId, tenant) &&
    equals(TenantIdSchema, context.tenantId, tenant)
  );
}

/**
 * The origin a target names as the only condition on its events.
 *
 * A target with any other condition beside it, or with none, names no origin.
 */
function onlyOrigin(target: Target): Origin | undefined {
  if (target.criterion.case !== "filters") {
    return undefined;
  }
  const { idFilter, filter: composites } = target.criterion.value;
  const [composite] = composites;
  const [only] = composite?.filter ?? [];
  if (
    idFilter !== undefined ||
    composites.length !== 1 ||
    composite?.operator !== CompositeFilter_CompositeOperator.ALL ||
    composite.compositeFilter.length > 0 ||
    composite.filter.length !== 1 ||
    only?.operator !== Filter_Operator.EQUAL ||
    only.fieldPath?.fieldName.join(".") !== "context.past_message" ||
    only.value === undefined
  ) {
    return undefined;
  }
  return AnyPacker.tryUnpack(only.value, OriginSchema);
}

/**
 * Whether a subscription names at least one target and a member may watch each of them.
 *
 * The events that carry a manager's reason are watched only as the outcome of
 * the person's own decision, whatever else allows them.
 */
async function mayWatch(
  targets: readonly Target[],
  context: ActorContext,
  asking: Asking,
  desk: AccessDesk,
): Promise<boolean> {
  if (targets.length === 0) {
    return false;
  }
  for (const target of targets) {
    if (REASONED_EVENTS.has(target.type)) {
      if (!watchesOwnOutcome(target, context, asking)) {
        return false;
      }
      continue;
    }
    const allowed =
      watchesOwnOutcome(target, context, asking) ||
      (asking.administrator && ADMINISTRATOR_EVENTS.has(target.type)) ||
      (await mayRead(target, asking, desk));
    if (!allowed) {
      return false;
    }
  }
  return true;
}

/**
 * The commands the application administrator may give, each with its
 * condition.
 */
const APPLICATION_ADMINISTRATOR_COMMANDS: readonly CommandRule<OrganizationId>[] = [
  rule(
    CreateOrganizationSchema,
    (command, organization: OrganizationId) => command.id?.value === organization.value,
  ),
  rule(
    RegisterMemberSchema,
    async (command, organization: OrganizationId, desk) =>
      command.organization?.value === organization.value &&
      command.role === OrganizationRole.ADMINISTRATOR &&
      command.registeredBy === undefined &&
      command.invoker.case === undefined &&
      (await desk.organization(organization)) !== undefined,
  ),
];

/**
 * The events the application administrator may watch in the organization a
 * request acts in: how the commands they give end.
 */
const APPLICATION_ADMINISTRATOR_EVENTS: ReadonlySet<string> = new Set(
  [
    OrganizationCreatedSchema,
    OrganizationAlreadyExistsSchema,
    MemberRegisteredSchema,
    MemberRegistrationFailedSchema,
    MemberAlreadyRegisteredSchema,
  ].map((schema) => TypeUrl.from(schema)),
);

/** The events that tell the application administrator how registering a tenant ended. */
const TENANT_EVENTS: ReadonlySet<string> = new Set(
  [TenantRegisteredSchema, TenantAlreadyRegisteredSchema, TenantDatabaseMissingSchema].map(
    (schema) => TypeUrl.from(schema),
  ),
);

/** Whether a subscription names at least one target and each of them is of the given types. */
function watchesOnly(targets: readonly Target[], types: ReadonlySet<string>): boolean {
  return targets.length > 0 && targets.every((target) => types.has(target.type));
}

/**
 * Decides whether the application administrator may make a request.
 *
 * 1. A request that names no organization works with the tenants. It may
 *    register a tenant, watch how the registration ended, and read the
 *    registered tenants.
 * 2. A command in the organization the request names must be one the
 *    application administrator may send there.
 * 3. A subscription there must be to the events that tell how such a command
 *    ended.
 * 4. A query and an application query there are refused.
 *
 * @param request The request.
 * @param desk Looks up what a rule needs to know.
 */
async function applicationAdministratorMay(
  request: IncomingRequest,
  desk: AccessDesk,
): Promise<boolean> {
  const organization = Policy.organizationNamed(request);
  if (organization === undefined) {
    return mayWorkWithTenants(request);
  }
  switch (request.kind) {
    case "command": {
      const command = request.message;
      const applies =
        command === undefined
          ? undefined
          : APPLICATION_ADMINISTRATOR_COMMANDS.find(({ schema }) => isMessage(command, schema));
      return command !== undefined && applies !== undefined
        ? applies.allows(command, organization, desk)
        : false;
    }
    case "subscribe":
      return watchesOnly(request.targets, APPLICATION_ADMINISTRATOR_EVENTS);
    case "query":
    case "app-query":
      return false;
    case "activate":
    case "cancel":
      return true;
  }
}

/** Decides whether the application administrator may make a request about the tenants. */
function mayWorkWithTenants(request: IncomingRequest): boolean {
  switch (request.kind) {
    case "command":
      return request.message !== undefined && isMessage(request.message, RegisterTenantSchema);
    case "subscribe":
      return watchesOnly(request.targets, TENANT_EVENTS);
    case "query":
    case "app-query":
      return false;
    case "activate":
    case "cancel":
      return true;
  }
}

/**
 * The rules of the gateway on the actions of a signed-in person and of an
 * application administrator.
 */
export const Policy = {
  /**
   * Decides whether a signed-in person may make a request.
   *
   * An application administrator may also register tenants and set
   * organizations up. A request about the tenants names no organization, and a
   * request that sets an organization up names it. Any other request of an
   * application administrator names the organization they belong to. For a
   * person:
   *
   * 1. Everything requires belonging to an organization, and being listed
   *    among its members.
   * 2. A command must be one a member may give.
   * 3. A query, and each target of a subscription, must be for something the
   *    member may see. A subscription may also ask for the outcome of a
   *    command the member sent. The events that carry a manager's reason for
   *    a denial or a revocation are watched only as the outcome of the
   *    person's own decision, so an ordinary member never sees the reason.
   * 4. An application query is refused: the application answers none to a
   *    member yet.
   *
   * @param desk Looks up what a rule needs to know.
   * @param administrators The email addresses of the application
   *   administrators, in lower case.
   * @returns The check the gateway runs on each request.
   */
  authorization(
    desk: AccessDesk,
    administrators: ReadonlySet<string>,
  ): (principal: AuthenticatedPrincipal, request: IncomingRequest) => Promise<boolean> {
    return async (principal, request) => {
      const { email, name, organization } = principal.attributes ?? {};
      if (Policy.administersApplication(administrators, email)) {
        if (await applicationAdministratorMay(request, desk)) {
          return true;
        }
        if (Policy.organizationNamed(request)?.value !== organization) {
          return false;
        }
      }
      if (email === undefined) {
        return false;
      }
      const signed: Signed = {
        person: create(PersonIdSchema, { uuid: principal.id }),
        email: create(EmailAddressSchema, { value: email }),
        name: name ?? email,
      };
      if (organization === undefined) {
        return false;
      }
      const organizationId = create(OrganizationIdSchema, { value: organization });
      const member = await desk.member(organizationId, signed.person);
      if (member === undefined) {
        return false;
      }
      const asking: Asking = {
        ...signed,
        organization: organizationId,
        member,
        administrator: member.role === OrganizationRole.ADMINISTRATOR,
      };
      switch (request.kind) {
        case "command": {
          const command = request.message;
          const applies =
            command === undefined
              ? undefined
              : MEMBER_COMMANDS.find(({ schema }) => isMessage(command, schema));
          return command !== undefined && applies !== undefined
            ? applies.allows(command, asking, desk)
            : false;
        }
        case "query":
          return mayRead(request.target, asking, desk);
        case "subscribe":
          return mayWatch(request.targets, request.requestedContext, asking, desk);
        case "app-query":
          return false;
        case "activate":
        case "cancel":
          return true;
      }
    };
  },

  /**
   * Checks whether the person a session belongs to is an application
   * administrator, by the email address the session names.
   *
   * @param administrators The email addresses of the application
   *   administrators, in lower case.
   * @param email The email address the session names, in any case.
   */
  administersApplication(administrators: ReadonlySet<string>, email: string | undefined): boolean {
    return email !== undefined && administrators.has(email.toLowerCase());
  },

  /**
   * Finds the organization a request names as the one it acts in.
   *
   * An application administrator may act in any organization. So the request
   * names the organization itself, as its tenant, and the policy checks that
   * its command names the same.
   */
  organizationNamed(request: IncomingRequest): OrganizationId | undefined {
    const tenant = request.requestedContext.tenantId?.kind;
    return tenant?.case === "value" && tenant.value !== ""
      ? create(OrganizationIdSchema, { value: tenant.value })
      : undefined;
  },
};
