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
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { MemberRegisteredSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_events_pb.js";
import { OrganizationImportedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";

import { ImportItemStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import {
  actor,
  closeResourcesBlackBoxes,
  loadResourcesContext,
  organizationId,
  memberships,
  resourcesBlackBox,
  testActorContext,
} from "../../given/resources-context.js";
import { awaitCatalogItem, registerAndAwaitResource } from "../../resource/given/resource.js";
import { registerMember } from "../given/member-registration.js";
import { awaitOrganizationView, createOrganization } from "../given/organization.js";
import {
  awaitImport,
  importedMember,
  importedResource,
  importOrganization,
} from "./given/organization-import.js";

const { recordEvents } = EventRecording.of(testActorContext);

beforeAll(loadResourcesContext, 30_000);
afterEach(closeResourcesBlackBoxes);

/** The organization administrator who imports in the tests. */
const olivia = "olivia@acme.example";

describe("OrganizationImportProcessManager should", () => {
  it("import every member and resource, with their managers, every resource closed for requests", async () => {
    const box = await resourcesBlackBox();
    const scope = box.onBehalfOf(actor);
    await createOrganization(scope);
    const added = await recordEvents(scope, MemberRegisteredSchema);
    await registerMember(scope, olivia, OrganizationRole.ADMINISTRATOR);
    await added.waitFor(box);
    await added.cancel();
    const importer = memberships.personOf(olivia);
    const done = await recordEvents(scope, OrganizationImportedSchema);
    const members = ["taras", "iryna", "maya", "noah", "petro", "ivan"].map((name) =>
      importedMember(`${name}@acme.example`),
    );

    await importOrganization(
      box,
      scope,
      importer,
      [importedMember(olivia, OrganizationRole.ADMINISTRATOR), ...members],
      [
        importedResource("prod-db", "Production database admins", [
          "taras@acme.example",
          "nobody@acme.example",
        ]),
        importedResource("finance", "Finance reports", ["nobody@acme.example"]),
      ],
    );

    expect(await done.waitFor(box)).toMatchObject({
      id: { value: organizationId },
      whenImported: { seconds: expect.any(BigInt) as bigint },
      importedBy: { uuid: importer },
    });
    await done.cancel();
    const [organization] = await awaitOrganizationView(
      box,
      scope,
      (view) => view.member.length === 7 && view.resource.length === 2,
    );
    expect(organization?.member.map((member) => member.emailAddress?.value).sort()).toEqual(
      [olivia, ...members.map((member) => member.emailAddress?.value)].sort(),
    );
    const database = await awaitCatalogItem(box, scope, "prod-db");
    expect(database.policy?.manager.map((manager) => manager.uuid)).toEqual([
      memberships.personOf("taras@acme.example"),
    ]);
    const finance = await awaitCatalogItem(box, scope, "finance");
    // None of its managers was imported, so the organization administrator who
    // imports manages it.
    expect(finance.policy?.manager.map((manager) => manager.uuid)).toEqual([importer]);
    expect(database.policy?.openForRequests).toBe(false);
    expect(finance.policy?.openForRequests).toBe(false);
  });

  it("leave out people of other organizations and resources whose names are taken", async () => {
    const box = await resourcesBlackBox();
    const scope = box.onBehalfOf(actor);
    await createOrganization(scope);
    await registerAndAwaitResource(box, scope, "ledger", { name: "Payroll" });
    memberships.belongTo("noah@globex.example", "globex");
    const done = await recordEvents(scope, OrganizationImportedSchema);

    await importOrganization(
      box,
      scope,
      "person-olivia",
      [importedMember("noah@globex.example"), importedMember("maya@acme.example")],
      [importedResource("payroll", "PAYROLL"), importedResource("vpn", "VPN")],
    );

    await done.waitFor(box);
    await done.cancel();
    const imported = await awaitImport(box, scope);
    expect(imported.member.map((member) => [member.emailAddress?.value, member.status])).toEqual([
      ["noah@globex.example", ImportItemStatus.NOT_IMPORTED],
      ["maya@acme.example", ImportItemStatus.IMPORTED],
    ]);
    expect(imported.resource.map((resource) => [resource.name, resource.status])).toEqual([
      ["PAYROLL", ImportItemStatus.NOT_IMPORTED],
      ["VPN", ImportItemStatus.IMPORTED],
    ]);
  });
});
