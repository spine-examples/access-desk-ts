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
import { AnyPacker } from "@spine-event-engine/core";
import { afterEach, describe, expect, it } from "vitest";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { ExternalIdentityViewSchema } from "@access-desk/identity-model/generated/accessdesk/identity/person/external_identity_pb.js";
import { OrganizationRole } from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import {
  AddMemberSchema,
  CreateOrganizationSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import {
  OrganizationImportPreparationFailedSchema,
  OrganizationImportPreparedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import { OrganizationSourceReadingFailure } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { closeOpened } from "./given/closing.js";
import {
  WORKSPACE,
  givenReadingApplication,
  prepareFromGoogleWorkspace,
} from "./given/google-workspace.js";
import {
  eventually,
  give,
  givenDatabaseOf,
  givenOrganization,
  givenTenantRegistered,
  givenServer,
  givenServerStorage,
  organizationView,
  stateOf,
  tenant,
  type Hosted,
} from "./given/hosted.js";
import {
  givenNoahAdded,
  givenNoahRegisteredIn,
  givenNoahSignedIn,
  NOAH,
  NOAHS_ACCOUNT,
  noahsFailedRegistrationIn,
  noahsMembership,
} from "./given/person.js";
import { registerTenant } from "./given/tenants.js";

let server: Hosted | undefined;
afterEach(async () => {
  await closeOpened();
  await server?.stop();
  server = undefined;
});

describe("The assembled application should", () => {
  it("hold the single-tenant Identity and Tenants contexts, and the multitenant Resources context", async () => {
    server = await givenServer();

    expect(server.identity.name.value).toBe("Identity");
    expect(server.identity.isMultitenant).toBe(false);
    expect(server.resources.name.value).toBe("Resources");
    expect(server.resources.isMultitenant).toBe(true);
    expect(server.tenants.name.value).toBe("Tenants");
    expect(server.tenants.isMultitenant).toBe(false);
  });

  it("register the tenant of an organization, and take the organization's work at once", async () => {
    const hosted = await givenServer();
    server = hosted;
    const initech = create(OrganizationIdSchema, { value: "initech" });
    await givenDatabaseOf(hosted.storage, "initech");

    await registerTenant(hosted, initech);

    expect(
      await eventually(
        () => hosted.tenantIndex.contains(tenant(initech)),
        (listed) => listed,
      ),
    ).toBe(true);
    await givenOrganization(hosted, initech);
    expect((await organizationView(hosted, initech))?.name).toBe("initech");
  });

  it("list a person among the organization's members as soon as they are added", async () => {
    const hosted = await givenServer();
    server = hosted;
    const acme = create(OrganizationIdSchema, { value: "acme" });
    await givenOrganization(hosted, acme);

    await givenNoahAdded(hosted, OrganizationRole.ADMINISTRATOR);

    const membership = await noahsMembership(hosted);
    const organization = await eventually(
      () => organizationView(hosted, acme),
      (view) => view?.member.length === 1,
    );
    expect(organization?.member).toMatchObject([
      {
        person: membership?.person,
        emailAddress: { value: "noah@acme.example" },
        role: OrganizationRole.ADMINISTRATOR,
      },
    ]);
  });

  it("let Noah sign in as the person he was added as", async () => {
    const hosted = await givenServer();
    server = hosted;
    const acme = create(OrganizationIdSchema, { value: "acme" });
    await givenOrganization(hosted, acme);
    await givenNoahAdded(hosted, OrganizationRole.MEMBER);
    await noahsMembership(hosted);

    const person = await givenNoahSignedIn(hosted);

    const organization = await organizationView(hosted, acme);
    expect(organization?.member.map((member) => member.person?.uuid)).toEqual([person]);
  });

  it("know the people it registered once it is restarted over their storage", async () => {
    const storage = await givenServerStorage();
    try {
      const before = await givenServer(storage);
      const person = await givenNoahSignedIn(before);
      await before.stop();

      const after = await givenServer(storage);
      try {
        const kept = await stateOf(
          after.identity.stand(),
          ExternalIdentityViewSchema,
          NOAHS_ACCOUNT,
        );
        expect(kept?.person?.uuid).toBe(person);
        expect(await givenNoahSignedIn(after)).toBe(person);
      } finally {
        await after.stop();
      }
    } finally {
      await storage.drop();
    }
  });

  it("keep the tenant of an organization registered while it runs, once it is restarted", async () => {
    const storage = await givenServerStorage();
    try {
      const before = await givenServer(storage);
      await givenTenantRegistered(before, "initech");
      await before.stop();

      const after = await givenServer(storage);
      try {
        const initech = create(OrganizationIdSchema, { value: "initech" });
        await givenOrganization(after, initech);

        expect((await organizationView(after, initech))?.name).toBe("initech");
      } finally {
        await after.stop();
      }
    } finally {
      await storage.drop();
    }
  });

  it("refuse what is given in an organization nobody registered", async () => {
    const hosted = await givenServer();
    server = hosted;
    const initech = create(OrganizationIdSchema, { value: "initech" });

    await expect(
      give(
        hosted.resources,
        CreateOrganizationSchema,
        create(CreateOrganizationSchema, { id: initech, name: "Initech" }),
        { organization: initech },
      ),
    ).rejects.toThrow(/is not registered/);
  });

  it("add a person the organization already lists", async () => {
    const hosted = await givenServer();
    server = hosted;
    const acme = create(OrganizationIdSchema, { value: "acme" });
    await givenOrganization(hosted, acme);
    const person = await givenNoahSignedIn(hosted);
    // An earlier adding got as far as the organization, and no further.
    await give(
      hosted.resources,
      AddMemberSchema,
      create(AddMemberSchema, {
        id: acme,
        person: { uuid: person },
        emailAddress: NOAH,
        role: OrganizationRole.MEMBER,
        addedBy: { uuid: person },
      }),
      { organization: acme },
    );
    await eventually(
      () => organizationView(hosted, acme),
      (view) => view?.member.length === 1,
    );

    await givenNoahAdded(hosted, OrganizationRole.MEMBER);

    expect((await noahsMembership(hosted))?.person?.uuid).toBe(person);
    expect((await organizationView(hosted, acme))?.member).toHaveLength(1);
  });

  it("fail to register a person in a second organization, as the Identity bounded context answers that the first claimed them", async () => {
    const hosted = await givenServer();
    server = hosted;
    const acme = create(OrganizationIdSchema, { value: "acme" });
    const globex = create(OrganizationIdSchema, { value: "globex" });
    await givenOrganization(hosted, acme);
    await givenOrganization(hosted, globex);
    await givenNoahAdded(hosted, OrganizationRole.MEMBER);
    await noahsMembership(hosted);

    await givenNoahRegisteredIn(hosted, globex);

    expect(await noahsFailedRegistrationIn(hosted, globex)).toBe(true);
    expect((await organizationView(hosted, globex))?.member).toEqual([]);
  });

  it("prepare an organization's import from its Google Workspace, read with the access the preparation carries", async () => {
    const application = await givenReadingApplication(WORKSPACE);

    const outcome = await prepareFromGoogleWorkspace(application, "access-of-noah");

    expect(AnyPacker.tryUnpack(outcome, OrganizationImportPreparedSchema)).toMatchObject({
      organization: { member: [{ emailAddress: { value: "noah@acme.example" } }] },
    });
    expect(application.readWith).toEqual(["access-of-noah"]);
  });

  it("fail to prepare the import when Google did not let the import read the Workspace", async () => {
    const application = await givenReadingApplication(
      OrganizationSourceReadingFailure.NOT_PERMITTED,
    );

    const outcome = await prepareFromGoogleWorkspace(application, "access-of-noah");

    expect(AnyPacker.tryUnpack(outcome, OrganizationImportPreparationFailedSchema)?.reason).toBe(
      OrganizationSourceReadingFailure.NOT_PERMITTED,
    );
  });
});
