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
import { expect } from "vitest";
import { MembershipIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { RegisterMemberSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_commands_pb.js";
import { MembershipViewSchema } from "@access-desk/identity-model/generated/accessdesk/identity/membership/membership_pb.js";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { AddMemberSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import {
  OrganizationViewSchema,
  type OrganizationView,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import { OrganizationViewQuery } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_query.js";
import type { OrganizationMember } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { stateOf } from "../../server/given/hosted.js";
import {
  eventually,
  organizationId,
  post,
  read,
  tenant,
  type Acting,
  type Running,
} from "./gateway.js";
import { session, signIn, type PEOPLE, type Signed } from "./sign-in.js";

/**
 * Has somebody add a person to an organization by their email address, in
 * that organization.
 */
export function registerMember(
  running: Running,
  as: Acting,
  organization: string,
  email: string,
  role: OrganizationRole = OrganizationRole.MEMBER,
  addedBy: string = as.person,
): Promise<string> {
  return post(
    running,
    { ...as, organization },
    RegisterMemberSchema,
    create(RegisterMemberSchema, {
      id: { emailAddress: { value: email } },
      organization: organizationId(organization),
      role,
      registeredBy: { uuid: addedBy },
    }),
  );
}

/**
 * Tries to add a person to an organization's members in the Resources bounded
 * context, through the gateway.
 *
 * People are not allowed to do that. The Member Registration process adds a
 * member, once the Identity bounded context claimed the person.
 */
export function addMember(
  running: Running,
  as: Acting,
  organization: string,
  person: string,
): Promise<string> {
  return post(
    running,
    as,
    AddMemberSchema,
    create(AddMemberSchema, {
      id: organizationId(organization),
      person: { uuid: person },
      emailAddress: { value: "somebody@acme.example" },
      role: OrganizationRole.ADMINISTRATOR,
      addedBy: { uuid: as.person },
    }),
  );
}

/**
 * Reads an organization, with its members, through the gateway, as the
 * browser client does.
 */
export function readOrganization(
  running: Running,
  as: Signed,
  of: string,
): Promise<OrganizationView[] | "refused"> {
  return read(
    running,
    { ...as, organization: of },
    OrganizationViewSchema,
    OrganizationViewQuery.create().byId(organizationId(of)).build(),
  );
}

/** Reads the membership of an email address, as the application server holds it. */
export function membership(running: Running, email: string) {
  return stateOf(
    running.identity.stand(),
    MembershipViewSchema,
    create(MembershipIdSchema, { emailAddress: { value: email } }),
  );
}

/** Reads what an organization records about one of its members, as the application server holds it. */
export async function member(
  running: Running,
  organization: string,
  person: string,
): Promise<OrganizationMember | undefined> {
  const view = await stateOf(
    running.resources.stand(),
    OrganizationViewSchema,
    organizationId(organization),
    { tenantId: tenant(organization) },
  );
  return view?.member.find((candidate) => candidate.person?.uuid === person);
}

/**
 * Has an organization administrator add an email address to their organization
 * as a member, and waits until the address is listed.
 */
export async function givenAdded(
  running: Running,
  administrator: Signed,
  organization: string,
  email: string,
): Promise<void> {
  expect(await registerMember(running, administrator, organization, email)).toBe("ok");
  await eventually(
    () => membership(running, email),
    (added) => added?.organization?.value === organization,
  );
}

/**
 * Signs in a person who was added to an organization, and checks that the
 * session works in it.
 */
export async function givenMember(
  running: Running,
  person: keyof typeof PEOPLE,
  organization: string,
): Promise<Signed> {
  const signed = await signIn(running, person);
  const { body } = await session(running, signed.token);
  expect((body.organization as { id: string } | null)?.id).toBe(organization);
  return signed;
}

/** Has the organization administrator add `maya` to Acme, and `maya` sign in. */
export async function givenMaya(running: Running, administrator: Signed): Promise<Signed> {
  await givenAdded(running, administrator, "acme", "maya@acme.example");
  return givenMember(running, "maya", "acme");
}
