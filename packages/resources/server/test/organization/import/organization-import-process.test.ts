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
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { EventRecording } from "@access-desk/testing/event-recording";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { ConfirmOrganizationImportSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import { MemberRegisteredSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import { ResourceRegisteredSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_events_pb.js";
import {
  OrganizationSourceReadSchema,
  OrganizationImportConfirmedSchema,
  OrganizationImportedSchema,
  OrganizationImportPreparationFailedSchema,
  OrganizationImportPreparationStartedSchema,
  OrganizationImportPreparedSchema,
  OrganizationMemberImportedSchema,
  OrganizationMembersImportCompletedSchema,
  OrganizationMemberNotImportedSchema,
  OrganizationResourceImportedSchema,
  OrganizationResourceNotImportedSchema,
  OrganizationResourcesImportCompletedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import {
  OrganizationAlreadyImportedSchema,
  OrganizationImportNotPreparedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections_pb.js";
import {
  ImportedOrganization_ResourceTypeSchema,
  OrganizationSourceReadingFailure,
  ImportItemStatus,
  MemberImportFailure,
  ResourceImportFailure,
  Sensitivity,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import {
  actor,
  closeResourcesBlackBoxes,
  loadResourcesContext,
  organizationId,
  memberships,
  outsideSystem,
  resourcesBlackBox,
  sourceAnswering,
  testActorContext,
} from "../../given/resources-context.js";
import { awaitCatalogItem, registerAndAwaitResource } from "../../resource/given/resource.js";
import { registerMember } from "../given/member-registration.js";
import { createOrganization } from "../given/organization.js";
import {
  awaitImport,
  importedMember,
  importedResource,
  importedOrganization,
  confirmImport,
  groupType,
  importOrganization,
  prepareAndAwaitImport,
  prepareImport,
  prepareImportWith,
} from "./given/organization-import.js";

const { expectRejection, recordEvents } = EventRecording.of(testActorContext);

beforeAll(loadResourcesContext, 30_000);
afterEach(closeResourcesBlackBoxes);

/** The organization administrator who imports in the tests. */
const olivia = "olivia@acme.example";

describe("OrganizationImportProcessManager should", () => {
  describe("handle 'PrepareOrganizationImport', and", () => {
    it("emit 'OrganizationImportPreparationStarted' with the outside system and the access to it", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const started = await recordEvents(scope, OrganizationImportPreparationStartedSchema);
      const source = sourceAnswering(importedOrganization([importedMember("noah@acme.example")]));

      expect((await prepareImportWith(scope, "person-olivia", source)).kind).toBe("ok");

      expect(await started.waitFor(box)).toEqual(
        create(OrganizationImportPreparationStartedSchema, {
          id: { value: organizationId },
          source,
          preparedBy: { uuid: "person-olivia" },
        }),
      );
      await started.cancel();
    });

    it("reject a preparation that arrives once the import was confirmed with 'OrganizationAlreadyImported', reading nothing", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      expect(
        (
          await importOrganization(
            box,
            scope,
            "person-olivia",
            [importedMember("noah@acme.example")],
            [importedResource("vpn", "VPN")],
          )
        ).kind,
      ).toBe("ok");
      const readBefore = [...outsideSystem.readWith];

      await expectRejection(box, scope, OrganizationAlreadyImportedSchema, () =>
        prepareImport(
          scope,
          "person-olivia",
          importedOrganization(
            [importedMember("liam@acme.example")],
            [importedResource("payroll", "Payroll")],
          ),
        ),
      );

      expect(outsideSystem.readWith).toEqual(readBefore);
    });
  });

  describe("react on 'OrganizationImportPreparationStarted', and", () => {
    it("read the organization from the outside system with the access", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const read = await recordEvents(scope, OrganizationSourceReadSchema);
      const organization = importedOrganization([importedMember("noah@acme.example")]);

      await prepareImport(scope, "person-olivia", organization);

      expect(await read.waitFor(box)).toEqual(
        create(OrganizationSourceReadSchema, {
          id: { value: organizationId },
          organization,
          preparedBy: { uuid: "person-olivia" },
        }),
      );
      expect(outsideSystem.readWith).toEqual(["access-1"]);
      await read.cancel();
    });
  });

  describe("react on 'OrganizationSourceRead', and", () => {
    it("emit 'OrganizationImportPrepared' with the people and resources read", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const prepared = await recordEvents(scope, OrganizationImportPreparedSchema);
      const organization = importedOrganization(
        [importedMember("noah@acme.example")],
        [importedResource("payroll", "Payroll")],
      );

      await prepareImport(scope, "person-olivia", organization);

      expect(await prepared.waitFor(box)).toMatchObject({
        id: { value: organizationId },
        preparedBy: { uuid: "person-olivia" },
        organization,
        whenPrepared: { seconds: expect.any(BigInt) as bigint },
      });
      await prepared.cancel();
    });

    it("keep the people and resources to look over, and the time they were prepared, replacing those prepared before", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization([importedMember("noah@acme.example")]),
      );

      const prepared = await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("maya@acme.example")],
          [importedResource("vpn", "VPN")],
        ),
      );

      expect(prepared).toMatchObject({
        preparedBy: { uuid: "person-olivia" },
        whenPrepared: { seconds: expect.any(BigInt) as bigint },
      });
      expect(prepared.organization?.member.map((member) => member.emailAddress?.value)).toEqual([
        "maya@acme.example",
      ]);
      expect(prepared.organization?.resource.map((resource) => resource.name)).toEqual(["VPN"]);
      expect(prepared.confirmedBy).toBeUndefined();
    });

    it("change nothing once the import was confirmed", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("vpn", "VPN")],
      );
      const prepared = await recordEvents(scope, OrganizationImportPreparedSchema);

      await scope.postEvent(
        OrganizationSourceReadSchema,
        create(OrganizationSourceReadSchema, {
          id: { value: organizationId },
          organization: importedOrganization([importedMember("liam@acme.example")]),
          preparedBy: { uuid: "person-olivia" },
        }),
      );

      // The import handles what it receives in order, so the rejection comes
      // after the reading that ended late.
      await expectRejection(box, scope, OrganizationAlreadyImportedSchema, () =>
        confirmImport(scope, "person-olivia", {
          members: ["noah@acme.example"],
          resources: ["vpn"],
        }),
      );
      expect(prepared.received).toEqual([]);
      const held = await awaitImport(box, scope, (state) => state.confirmedBy !== undefined);
      expect(held.organization?.member.map((member) => member.emailAddress?.value)).toEqual([
        "noah@acme.example",
      ]);
      await prepared.cancel();
    });
  });

  describe("react on 'OrganizationSourceReadingFailed', and", () => {
    it("emit 'OrganizationImportPreparationFailed' with the reason, keeping what was prepared before", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization([importedMember("noah@acme.example")]),
      );
      const failed = await recordEvents(scope, OrganizationImportPreparationFailedSchema);

      await prepareImportWith(
        scope,
        "person-olivia",
        sourceAnswering(OrganizationSourceReadingFailure.AUTHORIZATION_ENDED),
      );

      expect(await failed.waitFor(box)).toEqual(
        create(OrganizationImportPreparationFailedSchema, {
          id: { value: organizationId },
          reason: OrganizationSourceReadingFailure.AUTHORIZATION_ENDED,
          preparedBy: { uuid: "person-olivia" },
        }),
      );
      await failed.cancel();
      const held = await awaitImport(box, scope, (state) => state.organization !== undefined);
      expect(held.organization?.member.map((member) => member.emailAddress?.value)).toEqual([
        "noah@acme.example",
      ]);
    });
  });

  describe("handle 'ConfirmOrganizationImport', and", () => {
    it("import a resource as a type of its own, and the others with the policy chosen for their type", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("payroll", "Payroll"), importedResource("vpn", "VPN")],
        ),
      );
      const own = create(ImportedOrganization_ResourceTypeSchema, {
        name: { value: "payroll-system" },
        category: "Payroll systems",
        policy: {
          accessLevel: [
            { name: "Reader", rank: 1 },
            { name: "Editor", rank: 2 },
          ],
          maximumDuration: { seconds: 7n * 86_400n },
          sensitivity: Sensitivity.CONFIDENTIAL,
        },
      });

      expect(
        (
          await confirmImport(scope, "person-olivia", {
            members: ["noah@acme.example"],
            resources: ["vpn"],
            own: new Map([["payroll", own]]),
            resourceType: [groupType(14)],
          })
        ).kind,
      ).toBe("ok");

      const payroll = await awaitCatalogItem(box, scope, "payroll");
      expect(payroll.category).toBe("Payroll systems");
      expect(payroll.policy).toMatchObject({
        sensitivity: Sensitivity.CONFIDENTIAL,
        maximumDuration: { seconds: 604_800n },
        accessLevel: [{ name: "Reader" }, { name: "Editor" }],
      });
      const vpn = await awaitCatalogItem(box, scope, "vpn");
      expect(vpn.category).toBe("Google group");
      expect(vpn.policy).toMatchObject({
        sensitivity: Sensitivity.INTERNAL,
        maximumDuration: { seconds: 1_209_600n },
      });
    });

    it("emit 'OrganizationImportConfirmed' with the people and the resources to import, each resource with its category and policy", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const confirmed = await recordEvents(scope, OrganizationImportConfirmedSchema);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("payroll", "Payroll"), importedResource("boards", "Boards")],
        ),
      );

      expect(
        (
          await confirmImport(scope, "person-olivia", {
            members: ["noah@acme.example"],
            resources: ["payroll"],
          })
        ).kind,
      ).toBe("ok");

      expect(await confirmed.waitFor(box)).toMatchObject({
        id: { value: organizationId },
        member: [{ emailAddress: { value: "noah@acme.example" }, role: OrganizationRole.MEMBER }],
        resource: [
          {
            id: { uuid: "payroll" },
            name: "Payroll",
            category: "Google group",
          },
        ],
        confirmedBy: { uuid: "person-olivia" },
      });
      await confirmed.cancel();
    });

    it("import only the prepared people the organization administrator names, whatever the case of their address", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const confirmed = await recordEvents(scope, OrganizationImportConfirmedSchema);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example"), importedMember("maya@partner.example")],
          [importedResource("vpn", "VPN")],
        ),
      );

      await confirmImport(scope, "person-olivia", {
        members: ["Noah@Acme.example"],
        resources: ["vpn"],
      });

      expect(
        (await confirmed.waitFor(box)).member.map((member) => member.emailAddress?.value),
      ).toEqual(["noah@acme.example"]);
      await confirmed.cancel();
    });

    it("confirm the last preparation, which keeps the identifiers of the resources", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const confirmed = await recordEvents(scope, OrganizationImportConfirmedSchema);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("payroll", "Payroll")],
        ),
      );
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("payroll", "Payroll"), importedResource("boards", "Boards")],
        ),
      );

      await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example"],
        resources: ["payroll"],
      });

      expect((await confirmed.waitFor(box)).resource.map((resource) => resource.id?.uuid)).toEqual([
        "payroll",
      ]);
      await confirmed.cancel();
    });

    it("leave the import unconfirmed when the confirmation names a person, a resource, or a type the preparation does not hold", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const confirmed = await recordEvents(scope, OrganizationImportConfirmedSchema);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("payroll", "Payroll"), importedResource("vpn", "VPN")],
        ),
      );
      await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example", "stranger@elsewhere.example"],
        resources: ["vpn"],
      });
      await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example"],
        resources: ["vpn", "unknown"],
      });
      await scope.post(
        ConfirmOrganizationImportSchema,
        create(ConfirmOrganizationImportSchema, {
          id: { value: organizationId },
          confirmedBy: { uuid: "person-olivia" },
          member: [{ value: "noah@acme.example" }],
          resource: [
            { id: { uuid: "vpn" }, type: { case: "imported", value: { value: "drive" } } },
          ],
          resourceType: [
            {
              name: { value: "drive" },
              category: groupType(14).category,
              policy: groupType(14).policy,
            },
          ],
        }),
      );

      await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example"],
        resources: ["payroll"],
      });

      expect((await confirmed.waitFor(box)).resource.map((resource) => resource.id?.uuid)).toEqual([
        "payroll",
      ]);
      await confirmed.cancel();
    });

    it("describe a resource with no description by its name", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const confirmed = await recordEvents(scope, OrganizationImportConfirmedSchema);
      const vpn = importedResource("vpn", "VPN");
      vpn.description = " ";
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization([importedMember("noah@acme.example")], [vpn]),
      );

      await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example"],
        resources: ["vpn"],
      });

      expect((await confirmed.waitFor(box)).resource[0]?.description).toBe("VPN");
      await confirmed.cancel();
    });

    it("refuse a resource with no type to be imported as", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("payroll", "Payroll")],
        ),
      );

      const posted = await scope.post(
        ConfirmOrganizationImportSchema,
        create(ConfirmOrganizationImportSchema, {
          id: { value: organizationId },
          confirmedBy: { uuid: "person-olivia" },
          member: [{ value: "noah@acme.example" }],
          resource: [{ id: { uuid: "payroll" } }],
        }),
      );

      expect(posted.kind).toBe("error");
    });

    it("refuse a confirmation with no people or no resources to import", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("vpn", "VPN")],
        ),
      );

      const withoutPeople = await confirmImport(scope, "person-olivia", {
        members: [],
        resources: ["vpn"],
      });
      const withoutResources = await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example"],
        resources: [],
      });

      expect(withoutPeople.kind).toBe("error");
      expect(withoutResources.kind).toBe("error");
    });

    it("refuse a confirmation with a type whose longest access is shorter than a minute", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await prepareAndAwaitImport(
        box,
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("noah@acme.example")],
          [importedResource("vpn", "VPN")],
        ),
      );
      const brief = create(ImportedOrganization_ResourceTypeSchema, {
        name: { value: "group" },
        category: "Google group",
        policy: {
          accessLevel: [{ name: "Member", rank: 1 }],
          maximumDuration: { seconds: 59n },
          sensitivity: Sensitivity.INTERNAL,
        },
      });

      const chosen = await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example"],
        resources: ["vpn"],
        resourceType: [brief],
      });
      const own = await confirmImport(scope, "person-olivia", {
        members: ["noah@acme.example"],
        resources: [],
        own: new Map([["vpn", brief]]),
      });

      expect(chosen.kind).toBe("error");
      expect(own.kind).toBe("error");
    });

    it("reject an import that was not prepared with 'OrganizationImportNotPrepared'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);

      await expectRejection(box, scope, OrganizationImportNotPreparedSchema, () =>
        confirmImport(scope, "person-olivia", {
          members: ["noah@acme.example"],
          resources: ["vpn"],
        }),
      );
    });

    it("reject confirming the import again with 'OrganizationAlreadyImported'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      expect(
        (
          await importOrganization(
            box,
            scope,
            "person-olivia",
            [importedMember("noah@acme.example")],
            [importedResource("vpn", "VPN")],
          )
        ).kind,
      ).toBe("ok");

      await expectRejection(box, scope, OrganizationAlreadyImportedSchema, () =>
        confirmImport(scope, "person-olivia", {
          members: ["noah@acme.example"],
          resources: ["vpn"],
        }),
      );
    });
  });

  describe("react on 'OrganizationImportConfirmed', and", () => {
    it("register every person with the role prepared for them", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const registered = await recordEvents(scope, MemberRegisteredSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [
          importedMember("noah@acme.example", OrganizationRole.ADMINISTRATOR),
          importedMember("maya@acme.example"),
        ],
        [importedResource("vpn", "VPN")],
      );

      const noah = await registered.waitFor(
        box,
        (event) => event.id?.emailAddress?.value === "noah@acme.example",
      );
      const maya = await registered.waitFor(
        box,
        (event) => event.id?.emailAddress?.value === "maya@acme.example",
      );
      expect([noah.role, maya.role]).toEqual([
        OrganizationRole.ADMINISTRATOR,
        OrganizationRole.MEMBER,
      ]);
      await registered.cancel();
    });
  });

  describe("react on 'MemberRegistered', and", () => {
    it("record nothing for a registration delivered again", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const registered = await recordEvents(scope, MemberRegisteredSchema);
      const done = await recordEvents(scope, OrganizationImportedSchema);
      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("vpn", "VPN")],
      );
      const registration = await registered.waitFor(box);
      await done.waitFor(box);
      const memberImported = await recordEvents(scope, OrganizationMemberImportedSchema);

      await scope.postEvent(MemberRegisteredSchema, registration);

      // The import handles what it receives in order, so the rejection comes
      // after the registration delivered again.
      await expectRejection(box, scope, OrganizationAlreadyImportedSchema, () =>
        confirmImport(scope, "person-olivia", {
          members: ["noah@acme.example"],
          resources: ["vpn"],
        }),
      );
      expect(memberImported.received).toEqual([]);
      await memberImported.cancel();
      await registered.cancel();
      await done.cancel();
    });

    it("emit 'OrganizationMemberImported' with the person registered", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const memberImported = await recordEvents(scope, OrganizationMemberImportedSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("vpn", "VPN")],
      );

      expect(await memberImported.waitFor(box)).toEqual(
        create(OrganizationMemberImportedSchema, {
          id: { value: organizationId },
          emailAddress: { value: "noah@acme.example" },
          person: { uuid: memberships.personOf("noah@acme.example") },
        }),
      );
      await memberImported.cancel();
    });

    it("emit 'OrganizationMembersImportCompleted' once the last person was imported", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const membersImported = await recordEvents(scope, OrganizationMembersImportCompletedSchema);
      const imported = await recordEvents(scope, OrganizationImportedSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example"), importedMember("maya@acme.example")],
        [importedResource("vpn", "VPN")],
      );

      expect(await membersImported.waitFor(box)).toEqual(
        create(OrganizationMembersImportCompletedSchema, { id: { value: organizationId } }),
      );
      expect(await imported.waitFor(box)).toMatchObject({ id: { value: organizationId } });
      await membersImported.cancel();
      await imported.cancel();
    });
  });

  describe("react on 'MemberAlreadyRegistered', and", () => {
    it("count a person who is a member already as imported", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const registered = await recordEvents(scope, MemberRegisteredSchema);
      await registerMember(scope, olivia, OrganizationRole.ADMINISTRATOR);
      await registered.waitFor(box);
      await registered.cancel();
      const memberImported = await recordEvents(scope, OrganizationMemberImportedSchema);
      const imported = await recordEvents(scope, OrganizationImportedSchema);

      await importOrganization(
        box,
        scope,
        memberships.personOf(olivia),
        [importedMember(olivia, OrganizationRole.ADMINISTRATOR)],
        [importedResource("vpn", "VPN")],
      );

      expect(await memberImported.waitFor(box)).toEqual(
        create(OrganizationMemberImportedSchema, {
          id: { value: organizationId },
          emailAddress: { value: olivia },
          person: { uuid: memberships.personOf(olivia) },
        }),
      );
      expect(await imported.waitFor(box)).toMatchObject({ id: { value: organizationId } });
      await memberImported.cancel();
      await imported.cancel();
    });
  });

  describe("react on 'MemberRegistrationFailed', and", () => {
    it("emit 'OrganizationMemberNotImported' for a person of another organization, with the resources they do not manage", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      memberships.belongTo("noah@globex.example", "globex");
      const notImported = await recordEvents(scope, OrganizationMemberNotImportedSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@globex.example")],
        [
          importedResource("payroll", "Payroll", ["noah@globex.example"]),
          importedResource("vpn", "VPN"),
        ],
      );

      expect(await notImported.waitFor(box)).toEqual(
        create(OrganizationMemberNotImportedSchema, {
          id: { value: organizationId },
          emailAddress: { value: "noah@globex.example" },
          reason: MemberImportFailure.MEMBER_OF_OTHER_ORGANIZATION,
          managedResource: [{ uuid: "payroll" }],
        }),
      );
      await notImported.cancel();
    });

    it("keep a person of another organization as not imported, with the reason", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      memberships.belongTo("noah@globex.example", "globex");

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@globex.example")],
        [importedResource("vpn", "VPN")],
      );

      expect((await awaitImport(box, scope)).member).toMatchObject([
        {
          emailAddress: { value: "noah@globex.example" },
          status: ImportItemStatus.NOT_IMPORTED,
          reason: MemberImportFailure.MEMBER_OF_OTHER_ORGANIZATION,
        },
      ]);
    });
  });

  describe("react on 'ResourceRegistered', and", () => {
    it("record nothing for a registration delivered again", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const registered = await recordEvents(scope, ResourceRegisteredSchema);
      const done = await recordEvents(scope, OrganizationImportedSchema);
      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("vpn", "VPN")],
      );
      const registration = await registered.waitFor(box);
      await done.waitFor(box);
      const resourceImported = await recordEvents(scope, OrganizationResourceImportedSchema);

      await scope.postEvent(ResourceRegisteredSchema, registration);

      // The import handles what it receives in order, so the rejection comes
      // after the registration delivered again.
      await expectRejection(box, scope, OrganizationAlreadyImportedSchema, () =>
        confirmImport(scope, "person-olivia", {
          members: ["noah@acme.example"],
          resources: ["vpn"],
        }),
      );
      expect(resourceImported.received).toEqual([]);
      await resourceImported.cancel();
      await registered.cancel();
      await done.cancel();
    });

    it("emit 'OrganizationResourceImported' for the resource registered", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const resourceImported = await recordEvents(scope, OrganizationResourceImportedSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("vpn", "VPN")],
      );

      expect(await resourceImported.waitFor(box)).toEqual(
        create(OrganizationResourceImportedSchema, {
          id: { value: organizationId },
          resource: { uuid: "vpn" },
        }),
      );
      await resourceImported.cancel();
    });

    it("emit 'OrganizationResourcesImportCompleted' once the last resource was imported, then 'OrganizationImported'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const resourcesImported = await recordEvents(
        scope,
        OrganizationResourcesImportCompletedSchema,
      );
      const imported = await recordEvents(scope, OrganizationImportedSchema);
      const resourceImported = await recordEvents(scope, OrganizationResourceImportedSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("payroll", "Payroll"), importedResource("vpn", "VPN")],
      );

      expect(await resourcesImported.waitFor(box)).toEqual(
        create(OrganizationResourcesImportCompletedSchema, { id: { value: organizationId } }),
      );
      expect(await imported.waitFor(box)).toMatchObject({
        id: { value: organizationId },
        whenImported: { seconds: expect.any(BigInt) as bigint },
        importedBy: { uuid: "person-olivia" },
      });
      await resourceImported.waitFor(box, () => resourceImported.received.length === 2);
      // The import handles what it receives in order, so the rejection comes
      // after both registrations.
      await expectRejection(box, scope, OrganizationAlreadyImportedSchema, () =>
        confirmImport(scope, "person-olivia", {
          members: ["noah@acme.example"],
          resources: ["vpn"],
        }),
      );
      expect(resourcesImported.received).toHaveLength(1);
      expect(imported.received).toHaveLength(1);
      await resourcesImported.cancel();
      await imported.cancel();
      await resourceImported.cancel();
    });
  });

  describe("react on 'OrganizationResourcesImportCompleted', and", () => {
    it("record nothing for a completion delivered again", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const completed = await recordEvents(scope, OrganizationResourcesImportCompletedSchema);
      const done = await recordEvents(scope, OrganizationImportedSchema);
      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("vpn", "VPN")],
      );
      const completion = await completed.waitFor(box);
      const first = await done.waitFor(box);
      const again = await recordEvents(scope, OrganizationImportedSchema);

      await scope.postEvent(OrganizationResourcesImportCompletedSchema, completion);

      // The import handles what it receives in order, so the rejection comes
      // after the completion delivered again.
      await expectRejection(box, scope, OrganizationAlreadyImportedSchema, () =>
        confirmImport(scope, "person-olivia", {
          members: ["noah@acme.example"],
          resources: ["vpn"],
        }),
      );
      expect(again.received).toEqual([]);
      expect(first.whenImported).toBeDefined();
      await again.cancel();
      await completed.cancel();
      await done.cancel();
    });
  });

  describe("react on 'ResourceRegistrationFailed', and", () => {
    it("emit 'OrganizationResourceNotImported' for a resource whose name is taken", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await registerAndAwaitResource(box, scope, "ledger", { name: "Payroll" });
      const notImported = await recordEvents(scope, OrganizationResourceNotImportedSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("payroll", "payroll")],
      );

      expect(await notImported.waitFor(box)).toEqual(
        create(OrganizationResourceNotImportedSchema, {
          id: { value: organizationId },
          resource: { uuid: "payroll" },
          name: "payroll",
          reason: ResourceImportFailure.RESOURCE_NAME_ALREADY_USED,
        }),
      );
      await notImported.cancel();
    });

    it("keep a resource whose name is taken as not imported, with the reason", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await registerAndAwaitResource(box, scope, "ledger", { name: "Payroll" });

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("payroll", "payroll")],
      );

      expect((await awaitImport(box, scope)).resource).toMatchObject([
        {
          id: { uuid: "payroll" },
          status: ImportItemStatus.NOT_IMPORTED,
          reason: ResourceImportFailure.RESOURCE_NAME_ALREADY_USED,
        },
      ]);
    });

    it("count a resource that exists already as imported", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await registerAndAwaitResource(box, scope, "payroll", { name: "Ledger" });
      const resourceImported = await recordEvents(scope, OrganizationResourceImportedSchema);
      const imported = await recordEvents(scope, OrganizationImportedSchema);

      await importOrganization(
        box,
        scope,
        "person-olivia",
        [importedMember("noah@acme.example")],
        [importedResource("payroll", "Payroll")],
      );

      expect(await resourceImported.waitFor(box)).toEqual(
        create(OrganizationResourceImportedSchema, {
          id: { value: organizationId },
          resource: { uuid: "payroll" },
        }),
      );
      expect(await imported.waitFor(box)).toMatchObject({ id: { value: organizationId } });
      await resourceImported.cancel();
      await imported.cancel();
    });
  });
});
