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

import { create, type Message, type MessageShape } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { SignalEnvelopes, type MessageSchema } from "@spine-event-engine/core";
import { TenantIdSchema, UserIdSchema } from "@spine-event-engine/proto";
import {
  type Application,
  type BoundedContext,
  Server,
  SignalMetadata,
  type Stand,
  type StandReadOptions,
  type TenantIndex,
} from "@spine-event-engine/server";
import { TestStorages } from "@access-desk/testing/storage";
import type { GoogleWorkspaceClient } from "@access-desk/resources-server";
import { type OrganizationId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  AuditEntrySchema,
  type AuditEntry,
} from "@access-desk/resources-model/generated/accessdesk/resources/audit/audit_entry_pb.js";
import { CreateOrganizationSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import {
  OrganizationViewSchema,
  type OrganizationView,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";

import { closeAfterTest } from "./closing.js";

// Imported from compiled output, like the contexts it assembles: vitest cannot
// execute the handler classes' standard decorators from raw TypeScript source.
type AppModule = typeof import("../../../dist/src/index.js");
type Assembled = Awaited<ReturnType<AppModule["AccessDesk"]["assemble"]>>;
type ServerDatabases = import("../../../dist/src/index.js").ServerDatabases;

/**
 * The organizations the tests of the application work in.
 *
 * The server keeps only these, as only these are registered, and refuses
 * everything given in any other organization.
 */
export const ORGANIZATIONS = ["acme", "globex"] as const;

/** A running application server and its contexts, owned by a test. */
export interface Hosted {
  /** The HTTP address the server listens at. */
  readonly url: string;
  /** The storage the server keeps its data in. */
  readonly storage: ServerStorage;
  /** The tenant index of the server, with a tenant for each organization. */
  readonly tenantIndex: TenantIndex;
  /** The global, single-tenant Identity context. */
  readonly identity: BoundedContext;
  /** The organization-scoped Resources context. */
  readonly resources: BoundedContext;
  /** The global, single-tenant Tenants context. */
  readonly tenants: BoundedContext;
  /** The application the server serves. */
  readonly application: Application;
  /**
   * Stops the server, and closes the application with its contexts.
   *
   * It deletes the data the server kept, unless the test passed its storage in.
   */
  stop(): Promise<void>;
}

/** The storage of an application server, which a test can start a server over again. */
export interface ServerStorage {
  /** The databases the server keeps its data in, as its settings name them. */
  readonly settings: ServerDatabases;
  /** Deletes the data the storage kept. */
  drop(): Promise<void>;
}

/**
 * Creates the storage of an application server.
 *
 * It is a new shared database. The database of each organization is named
 * after the shared one, and deleted with it.
 */
export async function givenServerStorage(): Promise<ServerStorage> {
  const shared = await TestStorages.databases(1);
  const [url = ""] = shared.urls;
  const name = new URL(url).pathname.slice(1);
  return {
    settings: { url, organizationDatabase: `${name}_{organization}` },
    drop: async () => {
      await TestStorages.dropDatabasesStartingWith(`${name}_`);
      await shared.drop();
    },
  };
}

/**
 * Creates the database of an organization, as an application administrator
 * does, unless it exists already.
 */
export async function givenDatabaseOf(storage: ServerStorage, organization: string): Promise<void> {
  const app: AppModule = await import("../../../dist/src/index.js");
  const url = new URL(app.Storage.organizationDatabase(storage.settings, organization));
  await TestStorages.createDatabases([url.pathname.slice(1)]);
}

/**
 * Registers an organization with a running application server: creates the
 * organization's database, and adds its tenant to the server's tenant index.
 */
export async function givenTenantRegistered(hosted: Hosted, organization: string): Promise<void> {
  await givenDatabaseOf(hosted.storage, organization);
  await hosted.tenantIndex.keep(
    create(TenantIdSchema, { kind: { case: "value", value: organization } }),
  );
}

/** Encodes an organization's value ID as its Spine tenant. Each organization has one tenant. */
export function tenant(organization: OrganizationId) {
  return create(TenantIdSchema, { kind: { case: "value", value: organization.value } });
}

/** Creates the databases of the test organizations, unless they exist already. */
async function givenDatabasesOfOrganizations(storage: ServerStorage): Promise<void> {
  for (const organization of ORGANIZATIONS) {
    await givenDatabaseOf(storage, organization);
  }
}

/**
 * Provisions the tenants of the test organizations and lists them in the
 * tenant index of an assembled application, as registering them does.
 */
async function givenTenantsListed(app: AppModule, assembled: Assembled): Promise<void> {
  const provisioning = app.ApplicationTenantProvisioning.of(() => assembled.application);
  for (const organization of ORGANIZATIONS) {
    const tenant = create(TenantIdSchema, { kind: { case: "value", value: organization } });
    await provisioning.provision(tenant);
    await assembled.tenantIndex.keep(tenant);
  }
}

/**
 * Creates the storage of an application server, with the databases of the
 * organizations the tests work in.
 */
export async function givenStorageWithDatabases(): Promise<ServerStorage> {
  const storage = await givenServerStorage();
  await givenDatabasesOfOrganizations(storage);
  return storage;
}

/** The Google of a test that reads no Google Workspace, so that no test reaches the real one. */
const NO_GOOGLE: GoogleWorkspaceClient = {
  read: () => Promise.reject(new Error("The test reads no Google Workspace.")),
};

/**
 * Starts the application contexts on a free port, without creating an organization.
 *
 * The server keeps the organizations the tests work in, registered before it
 * listens, and its data in the storage of the run.
 */
export async function givenServer(
  storage?: ServerStorage,
  googleWorkspaceClient?: GoogleWorkspaceClient,
): Promise<Hosted> {
  const app: AppModule = await import("../../../dist/src/index.js");
  const kept = storage ?? (await givenServerStorage());
  await givenDatabasesOfOrganizations(kept);
  let url = "";
  const assembled = await app.AccessDesk.assemble({
    server: () => url,
    storage: await app.Storage.openServer(kept.settings),
    googleWorkspaceClient: googleWorkspaceClient ?? NO_GOOGLE,
  });
  await givenTenantsListed(app, assembled);
  const server = await Server.atPort(0, {
    services: { readerAdmission: "trusted-network" },
    resources: [assembled.memberships],
  })
    .setApplication(assembled.application)
    .start();
  url = server.baseUrl;
  const [identity, resources, tenants] = assembled.application.contexts();
  if (identity === undefined || resources === undefined || tenants === undefined) {
    throw new Error("The application was built without its three contexts.");
  }
  return {
    url,
    storage: kept,
    tenantIndex: assembled.tenantIndex,
    identity,
    resources,
    tenants,
    application: assembled.application,
    stop: async () => {
      await server.close();
      await assembled.application.close();
      if (storage === undefined) {
        await kept.drop();
      }
    },
  };
}

/** Starts an application server over new storage, stopped after the test. */
export async function givenRunningServer(): Promise<Hosted> {
  const server = await givenServer();
  closeAfterTest(() => server.stop());
  return server;
}

/** Posts a command directly to a context under the supplied actor and optional tenant. */
export async function give<Schema extends GenMessage<Message>>(
  context: BoundedContext,
  schema: Schema,
  command: MessageShape<Schema>,
  acting: {
    /** Spine actor/service identity, not an organization ID. */
    readonly actor?: string;
    /** Value ID of the organization whose tenant receives the command. */
    readonly organization?: OrganizationId;
  } = {},
): Promise<void> {
  await context.commandBus().post(
    SignalEnvelopes.command({
      context: new SignalMetadata().commandContext({
        actor: create(UserIdSchema, { value: acting.actor ?? "access-desk" }),
        ...(acting.organization === undefined ? {} : { tenantId: tenant(acting.organization) }),
      }),
      schema,
      message: command,
    }),
  );
}

/**
 * Creates an organization in a separate tenant, using its UUID as the display name,
 * and waits until its view shows it.
 */
export async function givenOrganization(
  hosted: Hosted,
  organization: OrganizationId,
): Promise<void> {
  await give(
    hosted.resources,
    CreateOrganizationSchema,
    create(CreateOrganizationSchema, { id: organization, name: organization.value }),
    { organization },
  );
  const shown = await eventually(
    () => organizationView(hosted, organization),
    (view) => view !== undefined,
  );
  if (shown === undefined) {
    throw new Error(`Organization ${organization.value} does not show in its view.`);
  }
}

/** Reads an organization's view from the organization's tenant; returns undefined before it appears. */
export function organizationView(
  hosted: Hosted,
  organization: OrganizationId,
): Promise<OrganizationView | undefined> {
  return stateOf(hosted.resources.stand(), OrganizationViewSchema, organization, {
    tenantId: tenant(organization),
  });
}

/** Reads the current state of one entity from a stand; returns undefined before it appears. */
export async function stateOf<Schema extends MessageSchema>(
  stand: Stand,
  schema: Schema,
  id: unknown,
  options?: StandReadOptions,
): Promise<MessageShape<Schema> | undefined> {
  const [found] = await stand.queryVersioned(schema, { ids: [id] }, options);
  return found?.state;
}

/** Reads the whole audit trail of an organization from the organization's tenant. */
export async function auditTrailOf(
  hosted: Hosted,
  organization: OrganizationId,
): Promise<AuditEntry[]> {
  const entries = await hosted.resources
    .stand()
    .readAllVersioned(AuditEntrySchema, { tenantId: tenant(organization) });
  return entries.map(({ state }) => state);
}

/** Repeats an eventually consistent read until accepted or the ten-second deadline passes. */
export async function eventually<Value>(
  read: () => Promise<Value>,
  accept: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const value = await read();
    if (accept(value) || Date.now() > deadline) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
