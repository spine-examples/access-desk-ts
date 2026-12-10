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

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { EventRecording } from "@access-desk/testing/event-recording";

import { ResourceAddedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/events_pb.js";
import { ResourceCreatedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/events_pb.js";
import {
  ResourceRegisteredSchema,
  ResourceRegistrationFailedSchema,
  ResourceRegistrationRequestedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_registration_events_pb.js";
import { ResourceRegistrationFailure } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { OrganizationResourceNameAlreadyUsedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/rejections_pb.js";

import {
  actor,
  closeResourcesBlackBoxes,
  loadResourcesContext,
  organizationId,
  resourcesBlackBox,
  testActorContext,
} from "../given/resources-context.js";
import { awaitOrganizationView, createOrganization } from "../organization/given/organization.js";
import { awaitCatalogItem, registerResource } from "./given/resource.js";

const { expectRejection, recordEvents } = EventRecording.of(testActorContext);

// The process manager is NONE-visibility, so each handler is observed through
// the domain facts and projections it produces.
beforeAll(loadResourcesContext, 30_000);
afterEach(closeResourcesBlackBoxes);

describe("ResourceRegistrationProcessManager should", () => {
  describe("handle 'RegisterResource', and", () => {
    it("admit a free name and emit 'ResourceRegistrationRequested'", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const requested = await recordEvents(scope, ResourceRegistrationRequestedSchema);
      try {
        expect((await registerResource(scope, "payroll")).kind).toBe("ok");
        expect((await requested.waitFor(box)).id?.uuid).toBe("payroll");
      } finally {
        await requested.cancel();
      }
    });

    it("emit 'ResourceRegistrationFailed' when the name is already used in the organization", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      expect((await registerResource(scope, "payroll-1", "Payroll")).kind).toBe("ok");
      await awaitOrganizationView(box, scope, (view) =>
        view.resource.some((resource) => resource.id?.uuid === "payroll-1"),
      );

      const failed = await recordEvents(scope, ResourceRegistrationFailedSchema);
      try {
        await expectRejection(box, scope, OrganizationResourceNameAlreadyUsedSchema, () =>
          registerResource(scope, "payroll-2", "payroll"),
        );
        expect(await failed.waitFor(box)).toMatchObject({
          id: { uuid: "payroll-2" },
          reason: ResourceRegistrationFailure.NAME_ALREADY_USED,
        });
      } finally {
        await failed.cancel();
      }
    });

    it("refuse a resource whose longest access is shorter than a minute", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");

      const posted = await registerResource(scope, "payroll", "payroll", {
        maximumDuration: { seconds: 59n },
      });

      expect(posted.kind).toBe("error");
    });
  });

  describe("handle 'RegisterResource' for a resource registered already, and", () => {
    it("emit 'ResourceRegistrationFailed', as the resource exists already", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const registered = await recordEvents(scope, ResourceRegisteredSchema);
      expect((await registerResource(scope, "payroll")).kind).toBe("ok");
      await registered.waitFor(box);
      await registered.cancel();

      const failed = await recordEvents(scope, ResourceRegistrationFailedSchema);
      try {
        expect((await registerResource(scope, "payroll", "Payroll again")).kind).toBe("ok");
        expect(await failed.waitFor(box)).toMatchObject({
          id: { uuid: "payroll" },
          organization: { value: organizationId },
          reason: ResourceRegistrationFailure.RESOURCE_ALREADY_EXISTS,
        });
      } finally {
        await failed.cancel();
      }
    });
  });

  describe("react on 'ResourceRegistrationRequested', and", () => {
    it("create the requested resource with its initial policy", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");
      const created = await recordEvents(scope, ResourceCreatedSchema);
      try {
        expect((await registerResource(scope, "payroll")).kind).toBe("ok");
        const event = await created.waitFor(box);
        expect(event.id?.uuid).toBe("payroll");
        expect(event.policy?.openForRequests).toBe(false);
      } finally {
        await created.cancel();
      }
    });
  });

  describe("react on 'ResourceCreated', and", () => {
    it("emit 'ResourceAdded' for the organization that owns the resource", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");

      const added = await recordEvents(scope, ResourceAddedSchema);
      try {
        expect((await registerResource(scope, "payroll")).kind).toBe("ok");
        expect(await added.waitFor(box)).toMatchObject({
          id: { value: organizationId },
          resourceId: { uuid: "payroll" },
          name: "payroll",
        });
      } finally {
        await added.cancel();
      }
    });
  });

  describe("react on 'ResourceAdded', and", () => {
    it("emit 'ResourceRegistered' once the resource is recorded", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      expect((await createOrganization(scope)).kind).toBe("ok");

      const registered = await recordEvents(scope, ResourceRegisteredSchema);
      try {
        expect((await registerResource(scope, "payroll")).kind).toBe("ok");
        const item = await awaitCatalogItem(box, scope, "payroll");
        expect(item.name).toBe("payroll");
        expect((await registered.waitFor(box)).id?.uuid).toBe("payroll");
      } finally {
        await registered.cancel();
      }
    });
  });
});
