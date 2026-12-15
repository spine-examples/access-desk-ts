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

import { create, type Message } from "@bufbuild/protobuf";
import type { AuthenticatedPrincipal, IncomingRequest } from "@spine-event-engine/auth";
import { AnyPacker, TypeUrls, type MessageSchema } from "@spine-event-engine/core";
import {
  ActorContextSchema,
  CommandIdSchema,
  OriginSchema,
  TenantIdSchema,
  type Origin,
} from "@spine-event-engine/proto";
import {
  AppQuerySchema,
  CompositeFilterSchema,
  CompositeFilter_CompositeOperator,
  FilterSchema,
  Filter_Operator,
  TargetSchema,
  type CompositeFilter,
  type Filter,
  type Target,
} from "@spine-event-engine/proto/client";
import { vi } from "vitest";
import { PersonIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { ResourceIdSchema } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { OrganizationViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import {
  OrganizationMemberSchema,
  OrganizationSourceSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/** The application administrators of the tests of a person: nobody. */
export const NOBODY: ReadonlySet<string> = new Set();

/** The application administrators of the tests of an application administrator. */
export const ADMINISTRATORS: ReadonlySet<string> = new Set(["ada@access-desk.example"]);

/** Maya, a member of Acme, as her session names her. */
export const principal: AuthenticatedPrincipal = {
  id: "person-1",
  attributes: { email: "maya@example.com", name: "Maya", organization: "acme" },
};

/** An application administrator who belongs to no organization, as their session names them. */
export const applicationAdministrator: AuthenticatedPrincipal = {
  id: "person-ada",
  attributes: { email: "ada@access-desk.example", name: "Ada" },
};

/** Maya's identifier, packed as a request carries it. */
export const me = AnyPacker.pack(PersonIdSchema, create(PersonIdSchema, { uuid: "person-1" }));
/** The identifier of another person, packed as a request carries it. */
export const somebodyElse = AnyPacker.pack(
  PersonIdSchema,
  create(PersonIdSchema, { uuid: "person-2" }),
);
/** The identifier of the payroll resource, packed as a request carries it. */
export const payroll = AnyPacker.pack(
  ResourceIdSchema,
  create(ResourceIdSchema, { uuid: "payroll" }),
);

/** The Google Workspace of Acme, with the access Maya granted at Google to read it. */
export const googleWorkspace = create(OrganizationSourceSchema, {
  kind: { case: "googleWorkspace", value: { accessToken: "access-of-maya" } },
});

/** Creates a desk that lists Maya in her organization with a role, and answers yes to the rest. */
export function desk(role: OrganizationRole = OrganizationRole.MEMBER) {
  const member = vi
    .fn()
    .mockResolvedValue(create(OrganizationMemberSchema, { person: { uuid: "person-1" }, role }));
  const manages = vi.fn().mockResolvedValue(true);
  const requested = vi.fn().mockResolvedValue(true);
  const organization = vi
    .fn()
    .mockResolvedValue(create(OrganizationViewSchema, { id: { value: "acme" }, name: "Acme" }));
  return { member, manages, requested, organization };
}

/** Builds the request of a command. */
export function command(message: Message, messageType = ""): IncomingRequest {
  return { kind: "command", message, messageType } as IncomingRequest;
}

/** Builds an application query whose message is an empty one of a kind. */
export function appQuery(schema: MessageSchema): IncomingRequest {
  return {
    kind: "app-query",
    query: create(AppQuerySchema, { message: AnyPacker.pack(schema, create(schema)) }),
  } as IncomingRequest;
}

/** Builds a subscription to the targets. */
export function subscription(...targets: readonly Target[]): IncomingRequest {
  return { kind: "subscribe", targets } as IncomingRequest;
}

/** Builds a query of a target, or a subscription to it, by the kind asked for. */
export function readOrWatch(kind: "query" | "subscribe", target: Target): IncomingRequest {
  return kind === "query" ? ({ kind, target } as IncomingRequest) : subscription(target);
}

/** Builds a request in the organization it names as its tenant, or in none. */
export function inOrganization(request: object, organization?: string): IncomingRequest {
  return {
    ...request,
    requestedContext:
      organization === undefined
        ? {}
        : { tenantId: create(TenantIdSchema, { kind: { case: "value", value: organization } }) },
  } as IncomingRequest;
}

/** Builds a target that asks for everything of one kind. */
export function everythingOf(schema: Parameters<typeof TypeUrls.derive>[0]) {
  return create(TargetSchema, {
    type: TypeUrls.derive(schema),
    criterion: { case: "includeAll", value: true },
  });
}

/** Builds a target for the read models of one kind whose column compares with a value. */
export function where(
  schema: Parameters<typeof TypeUrls.derive>[0],
  column: string,
  value: ReturnType<typeof AnyPacker.pack>,
  operator = Filter_Operator.EQUAL,
) {
  return create(TargetSchema, {
    type: TypeUrls.derive(schema),
    criterion: {
      case: "filters",
      value: { filter: [{ filter: [{ fieldPath: { fieldName: [column] }, value, operator }] }] },
    },
  });
}

/** Builds the origin of a command sent by a person in an organization, or in none if it is `null`. */
export function originOf(
  command: Parameters<typeof TypeUrls.derive>[0],
  {
    actor = "person-1",
    organization = "acme",
    id = "command-1",
  }: { actor?: string; organization?: string | null; id?: string } = {},
) {
  return create(OriginSchema, {
    message: {
      id: AnyPacker.pack(CommandIdSchema, create(CommandIdSchema, { uuid: id })),
      typeUrl: TypeUrls.derive(command),
    },
    actorContext: {
      actor: { value: actor },
      ...(organization === null
        ? {}
        : { tenantId: { kind: { case: "value", value: organization } } }),
    },
  });
}

/** Builds a target for the events of one kind a command caused, with more conditions if given. */
export function outcomeOf(
  event: Parameters<typeof TypeUrls.derive>[0],
  origin: Origin,
  ...more: readonly Filter[]
) {
  return create(TargetSchema, {
    type: TypeUrls.derive(event),
    criterion: {
      case: "filters",
      value: {
        filter: [
          {
            operator: CompositeFilter_CompositeOperator.ALL,
            filter: [
              {
                fieldPath: { fieldName: ["context", "past_message"] },
                operator: Filter_Operator.EQUAL,
                value: AnyPacker.pack(OriginSchema, origin),
              },
              ...more,
            ],
          },
        ],
      },
    },
  });
}

/**
 * Builds a target for the events of one kind a command caused, its condition bent out of shape.
 *
 * The condition on the origin may be joined by another operator, sit beside
 * nested conditions or identifiers, compare otherwise, or name another field.
 */
export function bentOutcomeOf(
  event: Parameters<typeof TypeUrls.derive>[0],
  origin: Origin,
  {
    joined = CompositeFilter_CompositeOperator.ALL,
    nested = [],
    ids = [],
    comparison = Filter_Operator.EQUAL,
    path = ["context", "past_message"],
  }: {
    joined?: CompositeFilter_CompositeOperator;
    nested?: readonly CompositeFilter[];
    ids?: readonly ReturnType<typeof AnyPacker.pack>[];
    comparison?: Filter_Operator;
    path?: readonly string[];
  } = {},
) {
  return create(TargetSchema, {
    type: TypeUrls.derive(event),
    criterion: {
      case: "filters",
      value: {
        ...(ids.length === 0 ? {} : { idFilter: { id: [...ids] } }),
        filter: [
          {
            operator: joined,
            filter: [
              {
                fieldPath: { fieldName: [...path] },
                operator: comparison,
                value: AnyPacker.pack(OriginSchema, origin),
              },
            ],
            compositeFilter: [...nested],
          },
        ],
      },
    },
  });
}

/** A nested condition that the events name another person as the requester. */
export const forSomebodyElse: CompositeFilter = create(CompositeFilterSchema, {
  operator: CompositeFilter_CompositeOperator.ALL,
  filter: [
    {
      fieldPath: { fieldName: ["snapshot", "requester"] },
      operator: Filter_Operator.EQUAL,
      value: somebodyElse,
    },
  ],
});

/** A condition that the events name Maya as their requester. */
export const forMe: Filter = create(FilterSchema, {
  fieldPath: { fieldName: ["requester"] },
  operator: Filter_Operator.EQUAL,
  value: me,
});

/** Builds a subscription to the targets by a person in an organization, or in none if it is `null`. */
export function watching(
  targets: readonly Target[],
  {
    actor = "person-1",
    organization = "acme",
  }: { actor?: string; organization?: string | null } = {},
): IncomingRequest {
  return {
    kind: "subscribe",
    targets,
    requestedContext: create(ActorContextSchema, {
      actor: { value: actor },
      ...(organization === null
        ? {}
        : { tenantId: { kind: { case: "value", value: organization } } }),
    }),
  } as IncomingRequest;
}

/** Builds a target for the read models of one kind kept under the given identifiers. */
export function byId(
  schema: Parameters<typeof TypeUrls.derive>[0],
  ...ids: ReturnType<typeof AnyPacker.pack>[]
) {
  return create(TargetSchema, {
    type: TypeUrls.derive(schema),
    criterion: { case: "filters", value: { idFilter: { id: ids } } },
  });
}
