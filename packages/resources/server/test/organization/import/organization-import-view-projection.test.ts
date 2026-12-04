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
import { OrganizationImport_Status } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/organization_import_pb.js";
import {
  MemberImportFailure,
  ResourceImportFailure,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import {
  actor,
  closeResourcesBlackBoxes,
  loadResourcesContext,
  memberships,
  resourcesBlackBox,
} from "../../given/resources-context.js";
import { registerAndAwaitResource } from "../../resource/given/resource.js";
import { createOrganization } from "../given/organization.js";
import {
  awaitImportView,
  importedMember,
  importedResource,
  importedOrganization,
  importOrganization,
  prepareImport,
} from "./given/organization-import.js";

beforeAll(loadResourcesContext, 30_000);
afterEach(closeResourcesBlackBoxes);

describe("OrganizationImportViewProjection should", () => {
  describe("react on 'OrganizationImportPrepared', and", () => {
    it("show the people and resources to look over, replacing those prepared before", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);

      await prepareImport(
        scope,
        "person-olivia",
        importedOrganization([importedMember("noah@acme.example")]),
      );
      await prepareImport(
        scope,
        "person-olivia",
        importedOrganization(
          [importedMember("maya@acme.example")],
          [importedResource("vpn", "VPN")],
        ),
      );

      const view = await awaitImportView(
        box,
        scope,
        (shown) => shown.organization?.member[0]?.emailAddress?.value === "maya@acme.example",
      );
      expect(view).toMatchObject({
        preparedBy: { uuid: "person-olivia" },
        whenPrepared: { seconds: expect.any(BigInt) as bigint },
      });
      expect(view.organization?.resource.map((resource) => resource.name)).toEqual(["VPN"]);
      expect(view.confirmedBy).toBeUndefined();
    });
  });

  describe("react on the events of the import, and", () => {
    it("show every person and resource with how far the import got with it, and why one could not be imported", async () => {
      const box = await resourcesBlackBox();
      const scope = box.onBehalfOf(actor);
      await createOrganization(scope);
      await registerAndAwaitResource(box, scope, "ledger", { name: "Payroll" });
      memberships.belongTo("noah@globex.example", "globex");

      await importOrganization(
        scope,
        "person-olivia",
        [importedMember("noah@globex.example"), importedMember("maya@acme.example")],
        [
          importedResource("payroll", "Payroll"),
          importedResource("vpn", "VPN", ["noah@globex.example"]),
        ],
      );

      expect(await awaitImportView(box, scope)).toMatchObject({
        confirmedBy: { uuid: "person-olivia" },
        whenImported: { seconds: expect.any(BigInt) as bigint },
        member: [
          {
            emailAddress: { value: "noah@globex.example" },
            status: OrganizationImport_Status.NOT_IMPORTED,
            managedResource: [{ uuid: "vpn" }],
            reason: MemberImportFailure.MEMBER_OF_OTHER_ORGANIZATION,
          },
          {
            emailAddress: { value: "maya@acme.example" },
            status: OrganizationImport_Status.IMPORTED,
          },
        ],
        resource: [
          {
            id: { uuid: "payroll" },
            name: "Payroll",
            status: OrganizationImport_Status.NOT_IMPORTED,
            reason: ResourceImportFailure.RESOURCE_NAME_ALREADY_USED,
          },
          { id: { uuid: "vpn" }, name: "VPN", status: OrganizationImport_Status.IMPORTED },
        ],
      });
    });
  });
});
