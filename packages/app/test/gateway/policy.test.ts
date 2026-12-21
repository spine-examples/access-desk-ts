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
import type { AuthenticatedPrincipal, IncomingRequest } from "@spine-event-engine/auth";
import { TypeUrl } from "@spine-event-engine/core";
import {
  CompositeFilter_CompositeOperator,
  Filter_Operator,
  TargetSchema,
} from "@spine-event-engine/proto/client";
import { describe, expect, it } from "vitest";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import {
  OrganizationSourceSchema,
  type OrganizationSource,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { RegisterMemberSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_commands_pb.js";
import { MemberRegisteredSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import { OrganizationCreatedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import {
  ConfirmOrganizationImportSchema,
  PrepareOrganizationImportSchema,
  ReadOrganizationSourceSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import {
  OrganizationImportPreparationFailedSchema,
  OrganizationImportPreparationStartedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import {
  OrganizationSourceReadingFailedSchema,
  OrganizationAlreadyImportedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections_pb.js";
import { OrganizationImportSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/organization_import_pb.js";
import { ClaimMemberSchema } from "@access-desk/identity-model/generated/accessdesk/identity/membership/commands_pb.js";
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
import { AuditEntrySchema } from "@access-desk/resources-model/generated/accessdesk/resources/audit/audit_entry_pb.js";
import { ResourceCatalogItemSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import {
  AddMemberSchema,
  CreateOrganizationSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import { RegisterResourceSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_commands_pb.js";
import { OrganizationViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import {
  ApproveAccessRequestSchema,
  CancelAccessRequestSchema,
  DenyAccessRequestSchema,
  SubmitAccessExtensionRequestSchema,
  SubmitAccessRequestSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import {
  AccessExtensionRequestSubmissionStartedSchema,
  AccessRequestApprovalStartedSchema,
  AccessRequestCanceledSchema,
  AccessRequestDeniedSchema,
  AccessRequestSubmissionStartedSchema,
  AccessRequestSubmittedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import {
  AccessLevelNotOfferedSchema,
  NotAnEligibleManagerSchema,
  RequestAlreadyDecidedSchema,
  RequestAlreadyPendingSchema,
  ResourceNotOpenForRequestsSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import { OpenResourceForRequestsSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/commands_pb.js";
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";
import { TenantRegisteredSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/events_pb.js";
import {
  TenantAlreadyRegisteredSchema,
  TenantDatabaseMissingSchema,
} from "@access-desk/tenants-model/generated/accessdesk/tenants/rejections_pb.js";
import type { AccessDesk } from "../../src/gateway/access-desk.js";
import { Policy } from "../../src/gateway/policy.js";
import {
  ADMINISTRATORS,
  NOBODY,
  appQuery,
  bentOutcomeOf,
  applicationAdministrator,
  byId,
  command,
  desk,
  everythingOf,
  googleWorkspace,
  inOrganization,
  forMe,
  forSomebodyElse,
  me,
  originOf,
  outcomeOf,
  payroll,
  principal,
  readOrWatch,
  somebodyElse,
  subscription,
  watching,
  where,
} from "./given/policy.js";

describe("Gateway policy should", () => {
  it("refuse everything to a person who belongs to no organization", async () => {
    const application = desk(OrganizationRole.ADMINISTRATOR);
    const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);
    const nowhere = { id: "person-1", attributes: { email: "maya@example.com", name: "Maya" } };
    const adding = create(RegisterMemberSchema, {
      id: { emailAddress: { value: "noah@example.com" } },
      organization: { value: "acme" },
      registeredBy: { uuid: "person-1" },
    });

    expect(await authorize(nowhere, command(adding))).toBe(false);
    expect(application.member).not.toHaveBeenCalled();
  });

  it("let an organization administrator add people only to their own organization, in their own name", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const addingTo = (organization: string, addedBy: string | null = "person-1") =>
      command(
        create(RegisterMemberSchema, {
          id: { emailAddress: { value: "noah@example.com" } },
          organization: { value: organization },
          ...(addedBy === null ? {} : { registeredBy: { uuid: addedBy } }),
        }),
      );

    expect(await administrator(principal, addingTo("acme"))).toBe(true);
    expect(await administrator(principal, addingTo("globex"))).toBe(false);
    expect(await member(principal, addingTo("acme"))).toBe(false);
    // Not in the name of another person, nor with the field left empty.
    expect(await administrator(principal, addingTo("acme", "person-2"))).toBe(false);
    expect(await administrator(principal, addingTo("acme", null))).toBe(false);
    // Nor as the import or the registration of the organization.
    const asImport = command(
      create(RegisterMemberSchema, {
        id: { emailAddress: { value: "noah@example.com" } },
        organization: { value: "acme" },
        registeredBy: { uuid: "person-1" },
        invoker: { case: "organizationImport", value: { value: "acme" } },
      }),
    );
    expect(await administrator(principal, asImport)).toBe(false);
  });

  it("let an organization administrator confirm the import of only their own organization, in their own name", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const confirming = (organization: string, confirmedBy = "person-1") =>
      command(
        create(ConfirmOrganizationImportSchema, {
          id: { value: organization },
          confirmedBy: { uuid: confirmedBy },
        }),
      );

    expect(await administrator(principal, confirming("acme"))).toBe(true);
    expect(await administrator(principal, confirming("globex"))).toBe(false);
    expect(await administrator(principal, confirming("acme", "person-2"))).toBe(false);
    expect(await member(principal, confirming("acme"))).toBe(false);
  });

  it("let an organization administrator prepare the import of only their own organization from its Google Workspace, in their own name", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const preparing = (organization: string, preparedBy = "person-1") =>
      command(
        create(PrepareOrganizationImportSchema, {
          id: { value: organization },
          source: googleWorkspace,
          preparedBy: { uuid: preparedBy },
        }),
      );

    expect(await administrator(principal, preparing("acme"))).toBe(true);
    expect(await administrator(principal, preparing("globex"))).toBe(false);
    expect(await administrator(principal, preparing("acme", "person-2"))).toBe(false);
    expect(await member(principal, preparing("acme"))).toBe(false);
  });

  it("refuse preparing an import from no outside system, or from one of no kind", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const preparing = (source?: OrganizationSource) =>
      command(
        create(PrepareOrganizationImportSchema, {
          id: { value: "acme" },
          ...(source === undefined ? {} : { source }),
          preparedBy: { uuid: "person-1" },
        }),
      );

    expect(await administrator(principal, preparing())).toBe(false);
    expect(await administrator(principal, preparing(create(OrganizationSourceSchema)))).toBe(false);
  });

  it("refuse to every browser the reading of the organization an import asks for", async () => {
    const reading = command(
      create(ReadOrganizationSourceSchema, {
        id: { value: "acme" },
        source: googleWorkspace,
        preparedBy: { uuid: "person-1" },
      }),
    );

    expect(
      await Policy.authorization(
        desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
        NOBODY,
      )(principal, reading),
    ).toBe(false);
  });

  it("refuse creating an organization to everybody who signed in", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );

    expect(
      await administrator(
        principal,
        command(create(CreateOrganizationSchema, { id: { value: "acme" }, name: "Acme" })),
      ),
    ).toBe(false);
  });

  it("let an organization administrator read and watch the import of the organization, and refuse a member", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const imports = create(TargetSchema, {
      type: TypeUrl.from(OrganizationImportSchema),
      criterion: { case: "includeAll", value: true },
    });

    for (const kind of ["query", "subscribe"] as const) {
      expect(await administrator(principal, readOrWatch(kind, imports))).toBe(true);
      expect(await member(principal, readOrWatch(kind, imports))).toBe(false);
    }
  });

  it("let an organization administrator watch a failed or rejected preparation of the import, and refuse a member and a query", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);

    for (const schema of [
      OrganizationImportPreparationFailedSchema,
      OrganizationAlreadyImportedSchema,
    ]) {
      const ends = everythingOf(schema);
      expect(await administrator(principal, subscription(ends))).toBe(true);
      expect(await member(principal, subscription(ends))).toBe(false);
      expect(await administrator(principal, readOrWatch("query", ends))).toBe(false);
    }
  });

  it("refuse to every browser watching the start of a preparation, which carries the access, and the reading of the organization", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );

    for (const schema of [
      OrganizationImportPreparationStartedSchema,
      OrganizationSourceReadingFailedSchema,
    ]) {
      expect(await administrator(principal, subscription(everythingOf(schema)))).toBe(false);
    }
  });

  it("refuse claiming a member for an organization to everybody", async () => {
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );

    expect(
      await administrator(
        principal,
        command(
          create(ClaimMemberSchema, {
            id: { emailAddress: { value: "noah@example.com" } },
            organization: { value: "acme" },
          }),
        ),
      ),
    ).toBe(false);
  });

  it("refuse missing email and missing organization before checking membership", async () => {
    const application = desk();
    const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);
    const reading = {
      kind: "query",
      target: everythingOf(OrganizationViewSchema),
    } as IncomingRequest;

    expect(await authorize({ id: "person-1", attributes: {} }, reading)).toBe(false);
    expect(
      await authorize({ id: "person-1", attributes: { email: "maya@example.com" } }, reading),
    ).toBe(false);
    expect(application.member).not.toHaveBeenCalled();
  });

  it("convert principal scalars to value objects for membership and refuse nonmembers", async () => {
    const application = desk();
    application.member.mockResolvedValueOnce(undefined);
    const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);
    const reading = {
      kind: "query",
      target: everythingOf(OrganizationViewSchema),
    } as IncomingRequest;

    expect(await authorize(principal, reading)).toBe(false);
    expect(application.member).toHaveBeenCalledWith(
      expect.objectContaining({ value: "acme" }),
      expect.objectContaining({ uuid: "person-1" }),
    );
  });

  it("allow member reads and subscriptions, but refuse an unlisted command", async () => {
    const application = desk();
    const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);
    const view = everythingOf(OrganizationViewSchema);

    expect(await authorize(principal, { kind: "query", target: view } as IncomingRequest)).toBe(
      true,
    );
    expect(await authorize(principal, subscription(view))).toBe(true);
    expect(await authorize(principal, command(create(AddMemberSchema)))).toBe(false);
    expect(await authorize(principal, { kind: "activate" } as IncomingRequest)).toBe(true);
    expect(await authorize(principal, { kind: "cancel" } as IncomingRequest)).toBe(true);
  });

  it("refuse every application query", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );

    expect(await member(principal, appQuery(OrganizationViewSchema))).toBe(false);
    expect(await administrator(principal, appQuery(OrganizationViewSchema))).toBe(false);
  });

  it("let a manager read and watch the audit trail of a resource they manage, and refuse any other member", async () => {
    const manager = desk();
    const member = desk();
    member.manages.mockResolvedValue(false);
    const everything = create(TargetSchema, {
      type: TypeUrl.from(AuditEntrySchema),
      criterion: { case: "includeAll", value: true },
    });

    for (const kind of ["query", "subscribe"] as const) {
      const asking = (target: typeof everything, application = manager) =>
        Policy.authorization(application as unknown as AccessDesk, NOBODY)(
          principal,
          readOrWatch(kind, target),
        );

      expect(await asking(where(AuditEntrySchema, "resource", payroll))).toBe(true);
      // The audit trail of the whole organization is not a manager's to see.
      expect(await asking(everything)).toBe(false);
      expect(await asking(where(AuditEntrySchema, "actor", me))).toBe(false);
      // Somebody who manages nothing sees no audit trail at all.
      expect(await asking(where(AuditEntrySchema, "resource", payroll), member)).toBe(false);
      expect(await asking(everything, member)).toBe(false);
    }
    expect(manager.manages).toHaveBeenCalledWith(
      expect.objectContaining({ value: "acme" }),
      expect.objectContaining({ uuid: "person-1" }),
      expect.objectContaining({ uuid: "payroll" }),
    );
  });

  it("let an organization administrator read and watch the audit trail of the whole organization", async () => {
    const administrator = desk(OrganizationRole.ADMINISTRATOR);
    administrator.manages.mockResolvedValue(false);
    const authorize = Policy.authorization(administrator as unknown as AccessDesk, NOBODY);
    const everything = create(TargetSchema, {
      type: TypeUrl.from(AuditEntrySchema),
      criterion: { case: "includeAll", value: true },
    });

    for (const kind of ["query", "subscribe"] as const) {
      expect(await authorize(principal, readOrWatch(kind, everything))).toBe(true);
      // Of a resource too, whether or not they manage it.
      expect(
        await authorize(principal, readOrWatch(kind, where(AuditEntrySchema, "resource", payroll))),
      ).toBe(true);
    }
  });

  it("let every member read and watch the organization and its catalog", async () => {
    const authorize = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);

    for (const schema of [OrganizationViewSchema, ResourceCatalogItemSchema]) {
      const everything = create(TargetSchema, {
        type: TypeUrl.from(schema),
        criterion: { case: "includeAll", value: true },
      });
      for (const kind of ["query", "subscribe"] as const) {
        expect(await authorize(principal, readOrWatch(kind, everything))).toBe(true);
      }
    }
  });

  it("refuse a subscription unless the member may watch each of its targets", async () => {
    const authorize = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const organization = everythingOf(OrganizationViewSchema);
    const auditTrail = everythingOf(AuditEntrySchema);

    expect(await authorize(principal, subscription(organization))).toBe(true);
    expect(await authorize(principal, subscription(organization, auditTrail))).toBe(false);
    expect(await authorize(principal, subscription())).toBe(false);
  });

  it("let a member read and watch only their own requests and grants", async () => {
    const application = desk();
    application.manages.mockResolvedValue(false);
    const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);
    const own = [
      where(AccessRequestViewSchema, "requester", me),
      where(AccessGrantViewSchema, "grantee", me),
    ];
    const notTheirs = [
      // Everything of the organization, or somebody else's.
      create(TargetSchema, {
        type: TypeUrl.from(AccessRequestViewSchema),
        criterion: { case: "includeAll", value: true },
      }),
      create(TargetSchema, {
        type: TypeUrl.from(AccessGrantViewSchema),
        criterion: { case: "includeAll", value: true },
      }),
      where(AccessRequestViewSchema, "requester", somebodyElse),
      where(AccessGrantViewSchema, "grantee", somebodyElse),
      // The right value under the wrong column, or a condition other than equality.
      where(AccessRequestViewSchema, "grantee", me),
      where(AccessGrantViewSchema, "requester", me),
      where(AccessRequestViewSchema, "requester", me, Filter_Operator.GREATER_THAN),
      // By identifier, which says nothing of whose it is.
      byId(AccessRequestViewSchema, me),
      // A resource the person does not manage.
      where(AccessRequestViewSchema, "resource", payroll),
      where(AccessGrantViewSchema, "resource", payroll),
    ];

    for (const kind of ["query", "subscribe"] as const) {
      for (const target of own) {
        expect(await authorize(principal, readOrWatch(kind, target))).toBe(true);
      }
      for (const target of notTheirs) {
        expect(await authorize(principal, readOrWatch(kind, target))).toBe(false);
      }
    }
  });

  it("refuse a request that puts a second condition beside the person's own", async () => {
    const authorize = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const own = {
      fieldPath: { fieldName: ["requester"] },
      value: me,
      operator: Filter_Operator.EQUAL,
    };
    const other = {
      fieldPath: { fieldName: ["requester"] },
      value: somebodyElse,
      operator: Filter_Operator.EQUAL,
    };
    const asking = (filters: object) =>
      ({
        kind: "query",
        target: create(TargetSchema, {
          type: TypeUrl.from(AccessRequestViewSchema),
          criterion: { case: "filters", value: filters },
        }),
      }) as IncomingRequest;

    // Either of two people, in one condition or in two.
    expect(await authorize(principal, asking({ filter: [{ filter: [own, other] }] }))).toBe(false);
    expect(
      await authorize(principal, asking({ filter: [{ filter: [own] }, { filter: [other] }] })),
    ).toBe(false);
    expect(
      await authorize(
        principal,
        asking({ filter: [{ filter: [own], compositeFilter: [{ filter: [other] }] }] }),
      ),
    ).toBe(false);
    // The person's, narrowed by identifiers the gateway cannot judge.
    expect(
      await authorize(principal, asking({ idFilter: { id: [me] }, filter: [{ filter: [own] }] })),
    ).toBe(false);
    // A column of a nested value.
    expect(
      await authorize(
        principal,
        asking({
          filter: [
            {
              filter: [
                {
                  fieldPath: { fieldName: ["snapshot", "requester"] },
                  value: me,
                  operator: Filter_Operator.EQUAL,
                },
              ],
            },
          ],
        }),
      ),
    ).toBe(false);
  });

  it("let a member watch how each command they sent ended", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const submitted = originOf(SubmitAccessRequestSchema);
    const extended = originOf(SubmitAccessExtensionRequestSchema);
    const canceled = originOf(CancelAccessRequestSchema);

    expect(
      await member(
        principal,
        watching([
          outcomeOf(AccessRequestSubmissionStartedSchema, submitted),
          outcomeOf(ResourceNotOpenForRequestsSchema, submitted),
          outcomeOf(AccessLevelNotOfferedSchema, submitted),
          outcomeOf(RequestAlreadyPendingSchema, submitted),
        ]),
      ),
    ).toBe(true);
    expect(
      await member(
        principal,
        watching([
          outcomeOf(AccessExtensionRequestSubmissionStartedSchema, extended),
          outcomeOf(ResourceNotOpenForRequestsSchema, extended),
          outcomeOf(RequestAlreadyPendingSchema, extended),
        ]),
      ),
    ).toBe(true);
    expect(
      await member(
        principal,
        watching([
          outcomeOf(AccessRequestCanceledSchema, canceled),
          outcomeOf(RequestAlreadyDecidedSchema, canceled),
        ]),
      ),
    ).toBe(true);
  });

  it("refuse watching how a command of another person ended, or a command sent in another organization", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const started = (origin: ReturnType<typeof originOf>) =>
      outcomeOf(AccessRequestSubmissionStartedSchema, origin);

    expect(
      await member(
        principal,
        watching([started(originOf(SubmitAccessRequestSchema, { actor: "person-2" }))]),
      ),
    ).toBe(false);
    expect(
      await member(
        principal,
        watching([started(originOf(SubmitAccessRequestSchema))], { actor: "person-2" }),
      ),
    ).toBe(false);
    expect(
      await member(
        principal,
        watching([started(originOf(SubmitAccessRequestSchema, { organization: "globex" }))]),
      ),
    ).toBe(false);
    expect(
      await member(
        principal,
        watching([started(originOf(SubmitAccessRequestSchema))], { organization: "globex" }),
      ),
    ).toBe(false);
  });

  it("refuse watching an event the command does not cause itself, or how a command a member does not send ended", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const submitted = originOf(SubmitAccessRequestSchema);

    // A later step of the request, and the outcome of another command.
    expect(
      await member(principal, watching([outcomeOf(AccessRequestSubmittedSchema, submitted)])),
    ).toBe(false);
    expect(
      await member(principal, watching([outcomeOf(AccessRequestCanceledSchema, submitted)])),
    ).toBe(false);
    expect(
      await member(
        principal,
        watching([
          outcomeOf(AccessRequestApprovalStartedSchema, originOf(ApproveAccessRequestSchema)),
        ]),
      ),
    ).toBe(false);
  });

  it("let a manager watch the denial or the revocation they sent, with its reason, and no other way", async () => {
    // A manager of the resource the decision is about, who passes every other check.
    const manager = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const reasoned = [
      [AccessRequestDeniedSchema, DenyAccessRequestSchema, SubmitAccessRequestSchema],
      [AccessGrantRevokedSchema, RevokeAccessGrantSchema, SubmitAccessExtensionRequestSchema],
    ] as const;

    for (const [event, decision, ownRequest] of reasoned) {
      // The outcome of the decision the manager sent.
      expect(await manager(principal, watching([outcomeOf(event, originOf(decision))]))).toBe(true);
      for (const asking of [manager, administrator]) {
        // The outcome of a decision somebody else sent, or of the person's own request.
        expect(
          await asking(
            principal,
            watching([outcomeOf(event, originOf(decision, { actor: "person-2" }))]),
          ),
        ).toBe(false);
        expect(await asking(principal, watching([outcomeOf(event, originOf(ownRequest))]))).toBe(
          false,
        );
        // By a condition on the person, on a resource they manage, or with none at all.
        for (const kind of ["query", "subscribe"] as const) {
          expect(await asking(principal, readOrWatch(kind, everythingOf(event)))).toBe(false);
          expect(
            await asking(principal, readOrWatch(kind, where(event, "resource", payroll))),
          ).toBe(false);
          expect(await asking(principal, readOrWatch(kind, where(event, "decided_by", me)))).toBe(
            false,
          );
        }
        // Beside a target the person may watch.
        expect(
          await asking(
            principal,
            watching([
              outcomeOf(AccessRequestCanceledSchema, originOf(CancelAccessRequestSchema)),
              everythingOf(event),
            ]),
          ),
        ).toBe(false);
      }
    }
  });

  it("let a person watch how the decision they sent was rejected", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);

    for (const [rejection, decision] of [
      [RequestAlreadyDecidedSchema, DenyAccessRequestSchema],
      [NotAnEligibleManagerSchema, DenyAccessRequestSchema],
      [NotResourceManagerSchema, RevokeAccessGrantSchema],
      [AccessGrantNotActiveSchema, RevokeAccessGrantSchema],
    ] as const) {
      expect(await member(principal, watching([outcomeOf(rejection, originOf(decision))]))).toBe(
        true,
      );
    }
  });

  it("refuse an ordinary member the denial of their request and the revocation of their grant, which carry a manager's reason", async () => {
    // A member who manages nothing, asking about their own request and grant.
    const desking = desk();
    desking.manages.mockResolvedValue(false);
    const member = Policy.authorization(desking as unknown as AccessDesk, NOBODY);

    for (const event of [AccessRequestDeniedSchema, AccessGrantRevokedSchema]) {
      for (const origin of [
        originOf(SubmitAccessRequestSchema),
        originOf(SubmitAccessExtensionRequestSchema),
        originOf(CancelAccessRequestSchema),
        originOf(DenyAccessRequestSchema, { actor: "person-2" }),
        originOf(RevokeAccessGrantSchema, { actor: "person-2" }),
      ]) {
        expect(await member(principal, watching([outcomeOf(event, origin)]))).toBe(false);
      }
      for (const kind of ["query", "subscribe"] as const) {
        expect(await member(principal, readOrWatch(kind, everythingOf(event)))).toBe(false);
        expect(await member(principal, readOrWatch(kind, where(event, "requester", me)))).toBe(
          false,
        );
      }
    }
  });

  it("keep the reason of a denial out of the requests a member reads, which name who decided and when", () => {
    const fields = AccessRequestViewSchema.fields.map((field) => field.name);

    expect(fields).toEqual(expect.arrayContaining(["decided_by", "when_decided"]));
    expect(fields).not.toContain("reason");
    expect(AccessGrantViewSchema.fields.map((field) => field.name)).not.toContain("reason");
  });

  it("refuse watching an outcome with another condition beside its origin, every outcome of a kind, or the outcome of a command with no ID", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);

    expect(
      await member(
        principal,
        watching([
          outcomeOf(
            AccessRequestSubmissionStartedSchema,
            originOf(SubmitAccessRequestSchema),
            forMe,
          ),
        ]),
      ),
    ).toBe(false);
    expect(
      await member(principal, watching([everythingOf(AccessRequestSubmissionStartedSchema)])),
    ).toBe(false);
    expect(
      await member(
        principal,
        watching([
          outcomeOf(
            AccessRequestSubmissionStartedSchema,
            originOf(SubmitAccessRequestSchema, { id: " " }),
          ),
        ]),
      ),
    ).toBe(false);
  });

  it("refuse watching an outcome whose origin is joined by another operator, sits beside other conditions or identifiers, compares otherwise, or names another field", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const canceled = originOf(CancelAccessRequestSchema);
    const bent = (shape: Parameters<typeof bentOutcomeOf>[2]) =>
      watching([bentOutcomeOf(AccessRequestCanceledSchema, canceled, shape)]);

    // The origin alone, as the client sends it, passes.
    expect(await member(principal, bent({}))).toBe(true);
    // Either the person's own cancel, or anybody's cancel of another person's request.
    expect(
      await member(
        principal,
        bent({ joined: CompositeFilter_CompositeOperator.EITHER, nested: [forSomebodyElse] }),
      ),
    ).toBe(false);
    expect(
      await member(principal, bent({ joined: CompositeFilter_CompositeOperator.EITHER })),
    ).toBe(false);
    expect(await member(principal, bent({ nested: [forSomebodyElse] }))).toBe(false);
    expect(await member(principal, bent({ ids: [me] }))).toBe(false);
    expect(await member(principal, bent({ comparison: Filter_Operator.GREATER_THAN }))).toBe(false);
    expect(await member(principal, bent({ path: ["context", "origin"] }))).toBe(false);
  });

  it("refuse watching how a command sent in no organization ended", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const nowhere = originOf(SubmitAccessRequestSchema, { organization: null });

    expect(
      await member(
        principal,
        watching([outcomeOf(AccessRequestSubmissionStartedSchema, nowhere)], {
          organization: null,
        }),
      ),
    ).toBe(false);
  });

  it("refuse a subscription that joins the outcome of the person's command with a target they may not watch", async () => {
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);

    expect(
      await member(
        principal,
        watching([
          outcomeOf(AccessRequestSubmissionStartedSchema, originOf(SubmitAccessRequestSchema)),
          everythingOf(AccessRequestCanceledSchema),
        ]),
      ),
    ).toBe(false);
  });

  it("let a manager read and watch the requests and grants of a resource they manage", async () => {
    const application = desk();
    const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);

    for (const schema of [AccessRequestViewSchema, AccessGrantViewSchema]) {
      for (const kind of ["query", "subscribe"] as const) {
        expect(
          await authorize(principal, readOrWatch(kind, where(schema, "resource", payroll))),
        ).toBe(true);
      }
    }
    expect(application.manages).toHaveBeenCalledWith(
      expect.objectContaining({ value: "acme" }),
      expect.objectContaining({ uuid: "person-1" }),
      expect.objectContaining({ uuid: "payroll" }),
    );
  });

  it("let a manager read and watch their own queue of requests, and nobody else's", async () => {
    const authorize = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);
    const asking = (kind: "query" | "subscribe", target: ReturnType<typeof byId>) =>
      authorize(principal, readOrWatch(kind, target));

    for (const kind of ["query", "subscribe"] as const) {
      expect(await asking(kind, byId(AccessDecisionAssignmentSchema, me))).toBe(true);
      expect(await asking(kind, byId(AccessDecisionAssignmentSchema, somebodyElse))).toBe(false);
      expect(await asking(kind, byId(AccessDecisionAssignmentSchema, me, somebodyElse))).toBe(
        false,
      );
      expect(await asking(kind, byId(AccessDecisionAssignmentSchema))).toBe(false);
      expect(
        await asking(
          kind,
          create(TargetSchema, {
            type: TypeUrl.from(AccessDecisionAssignmentSchema),
            criterion: { case: "includeAll", value: true },
          }),
        ),
      ).toBe(false);
    }
  });

  it("let an organization administrator register a resource only in the organization they entered, and not as the import", async () => {
    const registering = (organization: string | undefined, importing = false) =>
      command(
        create(RegisterResourceSchema, {
          id: { uuid: "payroll" },
          ...(organization === undefined ? {} : { organization: { value: organization } }),
          ...(importing
            ? { invoker: { case: "organizationImport" as const, value: { value: "acme" } } }
            : {}),
        }),
      );
    const administrator = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );
    const member = Policy.authorization(desk() as unknown as AccessDesk, NOBODY);

    expect(await administrator(principal, registering("acme"))).toBe(true);
    expect(await administrator(principal, registering("globex"))).toBe(false);
    expect(await administrator(principal, registering(undefined))).toBe(false);
    expect(await administrator(principal, registering("acme", true))).toBe(false);
    expect(await member(principal, registering("acme"))).toBe(false);
  });

  it("use the typed request id for cancellation and refuse a missing id", async () => {
    const application = desk();
    const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);

    expect(await authorize(principal, command(create(CancelAccessRequestSchema)))).toBe(false);
    expect(application.requested).not.toHaveBeenCalled();
    expect(
      await authorize(
        principal,
        command(create(CancelAccessRequestSchema, { id: { uuid: "req-1" } })),
      ),
    ).toBe(true);
    expect(application.requested).toHaveBeenCalledWith(
      expect.objectContaining({ value: "acme" }),
      expect.objectContaining({ uuid: "person-1" }),
      expect.objectContaining({ uuid: "req-1" }),
    );
  });

  it("require a resource id before either a manager or an organization administrator opens it", async () => {
    for (const role of [OrganizationRole.MEMBER, OrganizationRole.ADMINISTRATOR]) {
      const application = desk(role);
      const authorize = Policy.authorization(application as unknown as AccessDesk, NOBODY);

      expect(await authorize(principal, command(create(OpenResourceForRequestsSchema)))).toBe(
        false,
      );
      expect(application.manages).not.toHaveBeenCalled();
      expect(
        await authorize(
          principal,
          command(create(OpenResourceForRequestsSchema, { id: { uuid: "payroll" } })),
        ),
      ).toBe(true);
      if (role === OrganizationRole.MEMBER) {
        expect(application.manages).toHaveBeenCalledWith(
          expect.objectContaining({ value: "acme" }),
          expect.objectContaining({ uuid: "person-1" }),
          expect.objectContaining({ uuid: "payroll" }),
        );
      }
    }
  });
});

describe("Gateway policy, for the application administrator, should", () => {
  it("let the application administrator create only the organization the request names", async () => {
    const application = desk();
    const authorize = Policy.authorization(application as unknown as AccessDesk, ADMINISTRATORS);
    const creating = (organization: string) => ({
      kind: "command",
      message: create(CreateOrganizationSchema, { id: { value: organization } }),
    });

    expect(
      await authorize(applicationAdministrator, inOrganization(creating("acme"), "acme")),
    ).toBe(true);
    expect(
      await authorize(applicationAdministrator, inOrganization(creating("acme"), "globex")),
    ).toBe(false);
    expect(await authorize(applicationAdministrator, inOrganization(creating("acme")))).toBe(false);
    expect(application.member).not.toHaveBeenCalled();
  });

  it("let the application administrator register only an organization administrator, in nobody's name, in the organization the request names", async () => {
    const authorize = Policy.authorization(desk() as unknown as AccessDesk, ADMINISTRATORS);
    const registering = (
      fields: {
        readonly role?: OrganizationRole;
        readonly registeredBy?: string;
        readonly importing?: boolean;
      } = {},
    ) => ({
      kind: "command",
      message: create(RegisterMemberSchema, {
        id: { emailAddress: { value: "noah@example.com" } },
        organization: { value: "acme" },
        role: fields.role ?? OrganizationRole.ADMINISTRATOR,
        ...(fields.registeredBy === undefined
          ? {}
          : { registeredBy: { uuid: fields.registeredBy } }),
        ...(fields.importing === true
          ? { invoker: { case: "organizationImport" as const, value: { value: "acme" } } }
          : {}),
      }),
    });

    expect(await authorize(applicationAdministrator, inOrganization(registering({}), "acme"))).toBe(
      true,
    );
    expect(
      await authorize(applicationAdministrator, inOrganization(registering({}), "globex")),
    ).toBe(false);
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization(registering({ role: OrganizationRole.MEMBER }), "acme"),
      ),
    ).toBe(false);
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization(registering({ registeredBy: "person-1" }), "acme"),
      ),
    ).toBe(false);
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization(registering({ importing: true }), "acme"),
      ),
    ).toBe(false);
  });

  it("let the application administrator register the first organization administrator only once the organization is created", async () => {
    const application = desk();
    application.organization.mockResolvedValue(undefined);
    const authorize = Policy.authorization(application as unknown as AccessDesk, ADMINISTRATORS);
    const registering = {
      kind: "command",
      message: create(RegisterMemberSchema, {
        id: { emailAddress: { value: "noah@example.com" } },
        organization: { value: "acme" },
        role: OrganizationRole.ADMINISTRATOR,
      }),
    };

    expect(await authorize(applicationAdministrator, inOrganization(registering, "acme"))).toBe(
      false,
    );
    expect(application.organization).toHaveBeenCalledWith(
      expect.objectContaining({ value: "acme" }),
    );
  });

  it("let the application administrator watch only how their commands end, and read nothing", async () => {
    const authorize = Policy.authorization(desk() as unknown as AccessDesk, ADMINISTRATORS);
    const watching = (schema: Parameters<typeof everythingOf>[0]) =>
      inOrganization(subscription(everythingOf(schema)), "acme");

    expect(await authorize(applicationAdministrator, watching(OrganizationCreatedSchema))).toBe(
      true,
    );
    expect(await authorize(applicationAdministrator, watching(MemberRegisteredSchema))).toBe(true);
    expect(await authorize(applicationAdministrator, watching(OrganizationViewSchema))).toBe(false);
    // Each target of a subscription must be one of those events.
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization(
          subscription(
            everythingOf(OrganizationCreatedSchema),
            everythingOf(OrganizationViewSchema),
          ),
          "acme",
        ),
      ),
    ).toBe(false);
    expect(await authorize(applicationAdministrator, inOrganization(subscription(), "acme"))).toBe(
      false,
    );
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization(subscription(everythingOf(MemberRegisteredSchema))),
      ),
    ).toBe(false);
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization({ kind: "query", target: everythingOf(OrganizationViewSchema) }, "acme"),
      ),
    ).toBe(false);
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization(appQuery(OrganizationViewSchema), "acme"),
      ),
    ).toBe(false);
    expect(
      await authorize(applicationAdministrator, inOrganization({ kind: "activate" }, "acme")),
    ).toBe(true);
    expect(
      await authorize(applicationAdministrator, inOrganization({ kind: "cancel" }, "acme")),
    ).toBe(true);
  });

  it("refuse the application administrator every command of a member", async () => {
    const authorize = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      ADMINISTRATORS,
    );

    for (const message of [
      create(CancelAccessRequestSchema, { id: { uuid: "request-1" } }),
      create(RegisterResourceSchema, { organization: { value: "acme" } }),
      create(OpenResourceForRequestsSchema, { id: { uuid: "payroll" } }),
      create(AddMemberSchema, { id: { value: "acme" } }),
    ]) {
      expect(
        await authorize(
          applicationAdministrator,
          inOrganization({ kind: "command", message }, "acme"),
        ),
      ).toBe(false);
    }
  });

  it("let an application administrator who belongs to an organization act as its member only there, and only in a request that names it", async () => {
    const authorize = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      ADMINISTRATORS,
    );
    const inAcme: AuthenticatedPrincipal = {
      ...applicationAdministrator,
      attributes: { ...applicationAdministrator.attributes, organization: "acme" },
    };
    const registeringResource = (organization: string) => ({
      kind: "command",
      message: create(RegisterResourceSchema, { organization: { value: organization } }),
    });

    expect(await authorize(inAcme, inOrganization(registeringResource("acme"), "acme"))).toBe(true);
    expect(await authorize(inAcme, inOrganization(registeringResource("acme")))).toBe(false);
    expect(await authorize(inAcme, inOrganization(registeringResource("acme"), "globex"))).toBe(
      false,
    );
    expect(
      await authorize(
        inAcme,
        inOrganization(
          {
            kind: "command",
            message: create(CreateOrganizationSchema, { id: { value: "globex" } }),
          },
          "globex",
        ),
      ),
    ).toBe(true);
  });

  it("know an application administrator by the email address their session names, whatever its case", () => {
    expect(Policy.administersApplication(ADMINISTRATORS, "ADA@access-desk.example")).toBe(true);
    expect(Policy.administersApplication(ADMINISTRATORS, principal.attributes?.email)).toBe(false);
    expect(Policy.administersApplication(ADMINISTRATORS, undefined)).toBe(false);
  });

  it("let the application administrator register tenants, and watch how it ends, in a request that names no organization", async () => {
    const application = desk();
    const authorize = Policy.authorization(application as unknown as AccessDesk, ADMINISTRATORS);
    const registering = {
      kind: "command",
      message: create(RegisterTenantSchema, { id: { organization: { value: "initech" } } }),
    };

    expect(await authorize(applicationAdministrator, inOrganization(registering))).toBe(true);
    expect(await authorize(applicationAdministrator, inOrganization(registering, "initech"))).toBe(
      false,
    );
    for (const schema of [
      TenantRegisteredSchema,
      TenantAlreadyRegisteredSchema,
      TenantDatabaseMissingSchema,
    ]) {
      expect(
        await authorize(
          applicationAdministrator,
          inOrganization(subscription(everythingOf(schema))),
        ),
      ).toBe(true);
    }
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization({ kind: "query", target: everythingOf(OrganizationViewSchema) }),
      ),
    ).toBe(false);
    expect(
      await authorize(
        applicationAdministrator,
        inOrganization({
          kind: "command",
          message: create(CreateOrganizationSchema, { id: { value: "initech" } }),
        }),
      ),
    ).toBe(false);
    expect(application.member).not.toHaveBeenCalled();
  });

  it("refuse a person every request about the tenants", async () => {
    const authorize = Policy.authorization(
      desk(OrganizationRole.ADMINISTRATOR) as unknown as AccessDesk,
      NOBODY,
    );

    expect(
      await authorize(
        principal,
        inOrganization(
          {
            kind: "command",
            message: create(RegisterTenantSchema, { id: { organization: { value: "acme" } } }),
          },
          "acme",
        ),
      ),
    ).toBe(false);
    expect(
      await authorize(
        principal,
        inOrganization(subscription(everythingOf(TenantRegisteredSchema)), "acme"),
      ),
    ).toBe(false);
  });

  it("find the organization a request names as its tenant, and none when it names none", () => {
    expect(Policy.organizationNamed(inOrganization({ kind: "activate" }, "acme"))?.value).toBe(
      "acme",
    );
    expect(Policy.organizationNamed(inOrganization({ kind: "activate" }, ""))).toBeUndefined();
    expect(Policy.organizationNamed(inOrganization({ kind: "activate" }))).toBeUndefined();
  });
});
