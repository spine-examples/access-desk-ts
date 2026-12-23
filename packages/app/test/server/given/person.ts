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
import { EmailAddressSchema } from "@spine-event-engine/proto";
import {
  ExternalIdentityIdSchema,
  MembershipIdSchema,
  OrganizationIdSchema,
  type OrganizationId,
} from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { RegisterMemberSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_commands_pb.js";
import { MemberRegistrationFailedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import { AnyPacker } from "@spine-event-engine/core";
import { MembershipViewSchema } from "@access-desk/identity-model/generated/accessdesk/identity/membership/membership_pb.js";
import { LinkExternalIdentitySchema } from "@access-desk/identity-model/generated/accessdesk/identity/person/external_identity_commands_pb.js";
import { ExternalIdentityViewSchema } from "@access-desk/identity-model/generated/accessdesk/identity/person/external_identity_pb.js";
import {
  IdentityProvider,
  OrganizationRole,
} from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";

import { auditTrailOf, eventually, give, stateOf, type Hosted } from "./hosted.js";

/** The email address of the person the tests add. */
export const NOAH = create(EmailAddressSchema, { value: "noah@acme.example" });

/** The membership of that address. */
const NOAHS_MEMBERSHIP = create(MembershipIdSchema, { emailAddress: NOAH });

/** The Google account Noah signs in with. */
export const NOAHS_ACCOUNT = create(ExternalIdentityIdSchema, {
  provider: IdentityProvider.GOOGLE,
  subject: "1001",
});

/** Has Noah sign in, as the gateway does, and waits until his account is linked. */
export async function givenNoahSignedIn(hosted: Hosted): Promise<string> {
  await give(
    hosted.identity,
    LinkExternalIdentitySchema,
    create(LinkExternalIdentitySchema, {
      id: NOAHS_ACCOUNT,
      emailAddress: NOAH,
      name: "Noah Reyes",
    }),
  );
  const linked = await eventually(
    () => stateOf(hosted.identity.stand(), ExternalIdentityViewSchema, NOAHS_ACCOUNT),
    (view) => view?.person !== undefined,
  );
  return linked?.person?.uuid ?? "";
}

/** Has Acme add Noah to its members. */
export async function givenNoahAdded(hosted: Hosted, role: OrganizationRole): Promise<void> {
  await give(
    hosted.resources,
    RegisterMemberSchema,
    create(RegisterMemberSchema, {
      id: { emailAddress: NOAHS_MEMBERSHIP.emailAddress },
      organization: { value: "acme" },
      role,
    }),
    { organization: create(OrganizationIdSchema, { value: "acme" }) },
  );
}

/** Waits until Noah's membership names the person he is. */
export function noahsMembership(hosted: Hosted) {
  return eventually(
    () => stateOf(hosted.identity.stand(), MembershipViewSchema, NOAHS_MEMBERSHIP),
    (view) => view?.person !== undefined,
  );
}

/** Has another organization register Noah as its member. */
export async function givenNoahRegisteredIn(
  hosted: Hosted,
  organization: OrganizationId,
): Promise<void> {
  await give(
    hosted.resources,
    RegisterMemberSchema,
    create(RegisterMemberSchema, {
      id: { emailAddress: NOAHS_MEMBERSHIP.emailAddress },
      organization,
      role: OrganizationRole.MEMBER,
    }),
    { organization },
  );
}

/** Waits until the audit trail of an organization records that it failed to register Noah. */
export async function noahsFailedRegistrationIn(
  hosted: Hosted,
  organization: OrganizationId,
): Promise<boolean> {
  const failed = MemberRegistrationFailedSchema.typeName;
  const trail = await eventually(
    () => auditTrailOf(hosted, organization),
    (entries) => entries.some((entry) => AnyPacker.typeName(entry.event) === failed),
  );
  return trail.some((entry) => AnyPacker.typeName(entry.event) === failed);
}
