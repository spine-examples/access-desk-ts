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

import {
  OrganizationCreatedSchema,
  MemberAddedSchema,
  ResourceAddedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import {
  MemberAlreadyAddedSchema,
  OrganizationAlreadyExistsSchema,
  OrganizationResourceNameAlreadyUsedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/rejections_pb.js";

import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { CreateOrganizationSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";

import {
  actor,
  closeResourcesBlackBoxes,
  loadResourcesContext,
  organizationId,
  resourcesBlackBox,
  testActorContext,
} from "../given/resources-context.js";
import {
  addMember,
  addResource,
  awaitOrganizationView,
  createOrganization,
  readOrganizationViews,
} from "./given/organization.js";
import { registerResource } from "../resource/given/resource.js";

const { expectRejection, recordEvents } = EventRecording.of(testActorContext);

// The Organization aggregate is NONE-visibility, so each command handler is
// verified through the fact it publishes.
beforeAll(loadResourcesContext, 30_000);
afterEach(closeResourcesBlackBoxes);

describe("OrganizationAggregate should", () => {
  describe("handle 'CreateOrganization', and", () => {
    it("emit 'OrganizationCreated'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      const events = await recordEvents(scope, OrganizationCreatedSchema);

      expect((await createOrganization(scope, "Acme")).kind).toBe("ok");

      const event = await events.waitFor(box);
      expect(event).toEqual(
        create(OrganizationCreatedSchema, { id: { value: organizationId }, name: "Acme" }),
      );
      await events.cancel();
    });

    it("reject a second creation with 'OrganizationAlreadyExists'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope, "Acme")).kind).toBe("ok");

      await expectRejection(box, scope, OrganizationAlreadyExistsSchema, () =>
        createOrganization(scope, "Evil"),
      );
    });

    it("refuse an identifier other than 1 to 42 lower-case letters, digits, '-', and '_'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      const creating = (id: string) =>
        scope.post(
          CreateOrganizationSchema,
          create(CreateOrganizationSchema, { id: { value: id }, name: id }),
        );

      for (const refused of ["Acme", "acme corp", "a".repeat(43)]) {
        expect((await creating(refused)).kind).toBe("error");
      }
      expect((await creating("a".repeat(42))).kind).toBe("ok");
    });
  });

  describe("handle 'AddMember', and", () => {
    it("emit 'MemberAdded'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const events = await recordEvents(scope, MemberAddedSchema);

      expect((await addMember(scope, "maya")).kind).toBe("ok");

      const event = await events.waitFor(box);
      expect(event).toEqual(
        create(MemberAddedSchema, {
          id: { value: organizationId },
          person: { uuid: "maya" },
          emailAddress: { value: "maya@acme.example" },
          role: OrganizationRole.MEMBER,
          addedBy: { uuid: "maya" },
        }),
      );
      await events.cancel();
    });

    it("name the organization administrator who added the person", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const events = await recordEvents(scope, MemberAddedSchema);

      expect((await addMember(scope, "maya", OrganizationRole.MEMBER, "noah")).kind).toBe("ok");

      expect((await events.waitFor(box)).addedBy?.uuid).toBe("noah");
      await events.cancel();
    });

    it("add nobody to an organization not created yet, and add the person once it is", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      const events = await recordEvents(scope, MemberAddedSchema);
      await addMember(scope, "maya");

      expect((await createOrganization(scope)).kind).toBe("ok");
      expect((await addMember(scope, "noah")).kind).toBe("ok");

      expect((await events.waitFor(box)).person?.uuid).toBe("noah");
      expect(events.received.map((event) => event.person?.uuid)).toEqual(["noah"]);
      await events.cancel();
    });

    it("reject a person the organization lists already with 'MemberAlreadyAdded'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const events = await recordEvents(scope, MemberAddedSchema);
      expect((await addMember(scope, "maya")).kind).toBe("ok");
      await events.waitFor(box);
      await events.cancel();

      const rejection = await expectRejection(box, scope, MemberAlreadyAddedSchema, () =>
        addMember(scope, "maya", OrganizationRole.ADMINISTRATOR),
      );

      expect(rejection.person?.uuid).toBe("maya");
    });
  });

  describe("handle 'AddMember' as an organization administrator, and", () => {
    it("emit 'MemberAdded' with the organization administrator role", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const events = await recordEvents(scope, MemberAddedSchema);

      expect((await addMember(scope, "noah", OrganizationRole.ADMINISTRATOR)).kind).toBe("ok");

      expect((await events.waitFor(box)).role).toBe(OrganizationRole.ADMINISTRATOR);
      await events.cancel();
    });
  });

  describe("handle 'AddResource', and", () => {
    it("emit 'ResourceAdded'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const events = await recordEvents(scope, ResourceAddedSchema);

      expect((await registerResource(scope, "payroll")).kind).toBe("ok");

      const event = await events.waitFor(box);
      expect(event).toEqual(
        create(ResourceAddedSchema, {
          id: { value: organizationId },
          resourceId: { uuid: "payroll" },
          name: "payroll",
        }),
      );
      await events.cancel();
    });

    it("emit a duplicate resource-added fact without duplicating organization state", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      expect((await registerResource(scope, "payroll")).kind).toBe("ok");
      await awaitOrganizationView(box, scope, (view) =>
        view.resource.some((resource) => resource.id?.uuid === "payroll"),
      );

      const events = await recordEvents(scope, ResourceAddedSchema);
      try {
        expect((await addResource(scope, "payroll")).kind).toBe("ok");
        await events.waitFor(box, (event) => event.resourceId?.uuid === "payroll");

        expect(events.received).toEqual([
          create(ResourceAddedSchema, {
            id: { value: organizationId },
            resourceId: { uuid: "payroll" },
            name: "payroll",
          }),
        ]);
        const views = await readOrganizationViews(scope);
        expect(views[0]?.resource).toMatchObject([{ id: { uuid: "payroll" }, name: "payroll" }]);
        expect(views[0]?.resource).toHaveLength(1);
      } finally {
        await events.cancel();
      }
    });

    it("reject a differently identified resource with the same name, ignoring case", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      expect((await registerResource(scope, "payroll-a", "Payroll")).kind).toBe("ok");
      await awaitOrganizationView(box, scope, (view) =>
        view.resource.some((resource) => resource.id?.uuid === "payroll-a"),
      );

      const rejection = await expectRejection(
        box,
        scope,
        OrganizationResourceNameAlreadyUsedSchema,
        () => registerResource(scope, "payroll-b", " payroll "),
      );

      expect(rejection).toMatchObject({ resourceId: { uuid: "payroll-b" }, name: " payroll " });
      const views = await awaitOrganizationView(box, scope, (view) => view.resource.length > 0);
      expect(views[0]?.resource).toMatchObject([{ id: { uuid: "payroll-a" }, name: "Payroll" }]);
      expect(views[0]?.resource).toHaveLength(1);
    });
  });
});
