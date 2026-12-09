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
  type ServerEnvironmentDelivery,
  type TenantIndex,
} from "@spine-event-engine/server";
import type { StorageFactory } from "@spine-event-engine/storage";
import { IdentityContext } from "@access-desk/identity-server";
import { ResourcesContext, type GoogleWorkspaceClient } from "@access-desk/resources-server";
import { TenantsContext, type DeclaredTenantsContext } from "@access-desk/tenants-server";
import { typeRegistry } from "../../generated/model-registry.js";
import { Closing } from "../closing.js";
import { ReachedMemberships } from "./memberships.js";
import { AccessDeskDeliveryStrategy } from "./delivery-strategy.js";
import { ApplicationTenantProvisioning } from "./tenant-provisioning.js";

/** The options the application is assembled with. */
export interface AccessDeskOptions {
  /**
   * Returns the address of the application server, once it listens.
   *
   * The Resources bounded context uses it to ask the Identity bounded context
   * for the person an organization adds to its members.
   */
  readonly server: () => string;
  /**
   * The storage the application keeps its data in: each organization apart,
   * and everything that belongs to no organization together.
   */
  readonly storage: StorageFactory;
  /**
   * The delivery server the contexts take their messages from, shared with the
   * other workers of the application server.
   *
   * When left out, the messages wait in the shared database, and only this
   * process delivers them.
   */
  readonly delivery?: ServerEnvironmentDelivery;
  /** The client of Google Workspace that reads the data of organizations. */
  readonly googleWorkspaceClient: GoogleWorkspaceClient;
}

/** The assembled application. */
export interface AccessDesk {
  /** The application, with its three contexts, for a server to serve. */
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
   * Assembles Access Desk from its contexts.
   *
   * 1. Sets up the server environment over the storage. The messages go in
   *    the shards of `AccessDeskDeliveryStrategy`.
   * 2. Declares the Tenants bounded context, which opens its tenant index in
   *    the shared database. The Tenants bounded context lists each tenant it
   *    registers there, and the Resources bounded context takes only what is
   *    given in a listed tenant.
   * 3. Builds the application with the three contexts. The framework creates
   *    the tables of every registered organization, and starts watching the
   *    subscriptions people hold.
   *
   * When a step fails, closes what the steps before it opened.
   *
   * @param options The options to assemble the application with.
   * @returns The application, ready to be served.
   */
  async assemble(options: AccessDeskOptions): Promise<AccessDesk> {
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
    let application: Application | undefined;
    const provisioning = ApplicationTenantProvisioning.of(() => {
      if (application === undefined) {
        throw new Error("A tenant is registered before the application is built.");
      }
      return application;
    });
    let tenants: DeclaredTenantsContext;
    try {
      tenants = await TenantsContext.create({
        storage: options.storage,
        provisioning,
        subscriptions: new InMemorySubscriptionRegistry(),
      });
    } catch (error) {
      return abandon(error, [environment]);
    }
    const memberships = ReachedMemberships.through(options.server);
    const builder = Application.newBuilder();
    try {
      application = await builder
        .setServerEnvironment(environment)
        .setTenantIndex(tenants.index)
        .add(IdentityContext.create({ subscriptions: new InMemorySubscriptionRegistry() }))
        .add(
          ResourcesContext.create({
            memberships,
            googleWorkspaceClient: options.googleWorkspaceClient,
            subscriptions: new InMemorySubscriptionRegistry(),
          }),
        )
        .add(tenants.context)
        .build();
    } catch (error) {
      return abandon(error, [builder, tenants.index, environment, memberships]);
    }
    return { application, memberships, tenantIndex: application.tenantIndex() };
  },
};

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
