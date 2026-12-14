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
import { OrganizationSourceReadSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import { OrganizationSourceReadingFailedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections_pb.js";
import { OrganizationSourceReadingFailure } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import {
  actor,
  closeResourcesBlackBoxes,
  loadResourcesContext,
  organizationId,
  outsideSystem,
  resourcesBlackBox,
  sourceAnswering,
  testActorContext,
} from "../../given/resources-context.js";
import { createOrganization } from "../given/organization.js";
import {
  importedMember,
  importedOrganization,
  importedResource,
  prepareImportWith,
} from "./given/organization-import.js";

const { expectRejection, recordEvents } = EventRecording.of(testActorContext);

beforeAll(loadResourcesContext, 30_000);
afterEach(closeResourcesBlackBoxes);

describe("OrganizationSourceReading should", () => {
  describe("handle 'ReadOrganizationSource', and", () => {
    it("emit 'OrganizationSourceRead' with the organization read from the outside system the access was granted at", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      const read = await recordEvents(scope, OrganizationSourceReadSchema);
      const organization = importedOrganization(
        [importedMember("noah@acme.example")],
        [importedResource("vpn", "VPN")],
      );

      await prepareImportWith(scope, "person-olivia", sourceAnswering(organization));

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

    it("reject a reading the outside system fails with 'OrganizationSourceReadingFailed', with the reason", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);

      const rejection = await expectRejection(
        box,
        scope,
        OrganizationSourceReadingFailedSchema,
        () =>
          prepareImportWith(
            scope,
            "person-olivia",
            sourceAnswering(OrganizationSourceReadingFailure.NOT_PERMITTED),
          ),
      );

      expect(rejection).toEqual(
        create(OrganizationSourceReadingFailedSchema, {
          id: { value: organizationId },
          reason: OrganizationSourceReadingFailure.NOT_PERMITTED,
          preparedBy: { uuid: "person-olivia" },
        }),
      );
    });
  });
});
