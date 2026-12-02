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

import {
  Application,
  Environment,
  InMemorySubscriptionRegistry,
  ServerEnvironment,
  type ApplicationBuildOptions,
  type ServerEnvironmentDelivery,
  type TenantIndex,
} from "@spine-event-engine/server";
import type { StorageFactory } from "@spine-event-engine/storage";
import { IdentityContext } from "@access-desk/identity-server";
import {
  RemoteGoogleWorkspaceClient,
  ResourcesContext,
  type GoogleWorkspaceClient,
  type Memberships,
} from "@access-desk/resources-server";
import { typeRegistry } from "../../generated/model-registry.js";
import { Closing } from "../closing.js";
import { ReachedMemberships } from "./memberships.js";
import { AccessDeskDeliveryStrategy } from "./delivery-strategy.js";
import { AccessDeskTenantIndex } from "./tenant-index.js";

/** The options the application is assembled with. */
export interface AccessDeskOptions {
  /**
   * The storage the application keeps its data in: each organization apart,
   * and everything that belongs to no organization together.
   */
  readonly storage: StorageFactory;
}

/** The options the application is assembled with for the application server to serve. */
export interface AccessDeskServerOptions extends AccessDeskOptions {
  /**
   * Returns the address of the application server, once it listens.
   *
   * Resources uses it to ask Identity for the person an organization adds to
   * its members.
   */
  readonly server: () => string;
  /**
   * The delivery server the contexts take their messages from, shared with the
   * other workers of the application server.
   *
   * When left out, the messages wait in the shared database, and only this
   * process delivers them.
   */
  readonly delivery?: ServerEnvironmentDelivery;
  /** The client of Google Workspace that reads the data of organizations. */
  readonly googleWorkspaceClient?: GoogleWorkspaceClient;
}

/** The assembled application. */
export interface AccessDesk {
  /** The application, with both contexts, for a server to serve. */
  readonly application: Application;
  /**
   * The memberships, which the Resources bounded context claims for the
   * people an organization registers.
   *
   * It holds a connection to the application server, which the server closes
   * when it stops.
   */
  readonly memberships: ReachedMemberships;
  /** The tenant index of the application, with a tenant for each organization. */
  readonly tenantIndex: TenantIndex;
}

/** Assembles the application. */
export const AccessDesk = {
  /**
   * Assembles Access Desk from its contexts, for the application server to
   * serve.
   *
   * As it builds the application, the framework creates the tables of every
   * registered organization, and starts watching the subscriptions people
   * hold.
   *
   * @param options The options to assemble the application with.
   * @returns The application, ready to be served.
   */
  async assemble(options: AccessDeskServerOptions): Promise<AccessDesk> {
    const memberships = ReachedMemberships.through(options.server);
    let application: Application;
    try {
      application = await assembled(
        options,
        memberships,
        options.googleWorkspaceClient ?? new RemoteGoogleWorkspaceClient(),
      );
    } catch (error) {
      return abandon(error, [memberships]);
    }
    return { application, memberships, tenantIndex: application.tenantIndex() };
  },

  /**
   * Assembles Access Desk from its contexts for administrative work, such as
   * preparing and registering a tenant.
   *
   * The application has the storage alone: no delivery, and no application
   * server to claim members through. As it is built, it creates no tables and
   * watches no subscriptions. Closing it closes the storage.
   *
   * @param options The options to assemble the application with.
   * @returns The application.
   */
  async assembleForAdministration(options: AccessDeskOptions): Promise<Application> {
    return await assembled({ storage: options.storage }, NO_MEMBERSHIPS, NO_GOOGLE_WORKSPACES, {
      createStorageStructures: false,
      startSubscriptionMonitoring: false,
    });
  },
};

/** The memberships of an application assembled for administrative work, which claims no members. */
const NO_MEMBERSHIPS: Memberships = {
  claim: () =>
    Promise.reject(
      new Error("An application assembled for administrative work claims no members."),
    ),
};

/**
 * The Google Workspaces of an application assembled for administrative work,
 * which reads none.
 */
const NO_GOOGLE_WORKSPACES: GoogleWorkspaceClient = {
  read: () =>
    Promise.reject(
      new Error("An application assembled for administrative work reads no Google Workspace."),
    ),
};

/**
 * Assembles Access Desk from its contexts.
 *
 * 1. Sets up the server environment over the storage. The messages go in
 *    the shards of `AccessDeskDeliveryStrategy`.
 * 2. Opens the tenant index, the one list of the organizations, kept in the
 *    shared database. Resources takes only what is given in a registered
 *    organization.
 * 3. Builds the application with both contexts.
 */
async function assembled(
  options: AccessDeskOptions & { readonly delivery?: ServerEnvironmentDelivery },
  memberships: Memberships,
  googleWorkspaceClient: GoogleWorkspaceClient,
  build?: ApplicationBuildOptions,
): Promise<Application> {
  let environment: ServerEnvironment;
  try {
    environment = ServerEnvironment.newBuilder()
      .under(Environment.instance().type, (settings) => {
        settings.use({
          storageFactory: options.storage,
          typeRegistry,
          deliveryStrategy: AccessDeskDeliveryStrategy,
          ...(options.delivery === undefined ? {} : { delivery: options.delivery }),
        });
      })
      .build();
  } catch (error) {
    return abandon(error, [options.delivery, options.storage]);
  }
  let tenantIndex: TenantIndex;
  try {
    tenantIndex = await AccessDeskTenantIndex.open(options.storage);
  } catch (error) {
    return abandon(error, [environment]);
  }
  const builder = Application.newBuilder();
  try {
    return await builder
      .setServerEnvironment(environment)
      .setTenantIndex(tenantIndex)
      .add(IdentityContext.create({ subscriptions: new InMemorySubscriptionRegistry() }))
      .add(
        ResourcesContext.create({
          memberships,
          googleWorkspaceClient,
          subscriptions: new InMemorySubscriptionRegistry(),
        }),
      )
      .build(build);
  } catch (error) {
    return abandon(error, [builder, tenantIndex, environment]);
  }
}

/**
 * Closes what was opened for an application that was not built, and throws
 * why it was not built.
 *
 * @param error The cause of the failed build.
 * @param opened The resources opened for it, in the order to close them;
 *   `undefined` stands for one that was not given.
 */
async function abandon(
  error: unknown,
  opened: readonly ({ close(): unknown } | undefined)[],
): Promise<never> {
  try {
    await Closing.inOrder(...opened.filter((resource) => resource !== undefined));
  } catch (cleanup) {
    throw new AggregateError(
      [error, cleanup],
      "The application was not built, and not everything opened for it closed.",
    );
  }
  throw error;
}
