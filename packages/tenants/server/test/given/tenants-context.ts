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
import { AnyPacker, TypeUrls } from "@spine-event-engine/core";
import { SignalMetadata } from "@spine-event-engine/server";
import { type ActorContext, UserIdSchema } from "@spine-event-engine/proto";
import { QueryIdSchema, QuerySchema, TargetSchema } from "@spine-event-engine/proto/client";
import { BlackBox, type BlackBoxScope } from "@spine-event-engine/testing";
import { TestStorages, type TestStorage } from "@access-desk/testing/storage";
import { EventRecording } from "@access-desk/testing/event-recording";

import { typeRegistry } from "../../generated/model-registry.js";

/** The application administrator acting in the tests. */
export const actor = "application-administrator";

const signalMetadata = new SignalMetadata();

/** Builds the actor context for reads and subscriptions, with no tenant. */
export function testActorContext(): ActorContext {
  return signalMetadata.actorContext({ actor: create(UserIdSchema, { value: actor }) });
}

/** Records events and rejections. */
export const { expectRejection, recordEvents } = EventRecording.of(testActorContext);

// Imported from compiled output: vitest cannot execute the handler classes'
// standard decorators from raw TypeScript source.
type TenantsModule = typeof import("../../dist/src/index.js");
type TenantStorage = import("../../dist/src/index.js").TenantStorage;
let tenants: TenantsModule | undefined;

/** Loads the compiled Tenants context once, for a suite's `beforeAll`. */
export async function loadTenantsContext(): Promise<void> {
  tenants = await import("../../dist/src/index.js");
}

/** Returns the compiled Tenants package. */
export function tenantsModule(): TenantsModule {
  if (tenants === undefined) {
    throw new Error("Call loadTenantsContext() in beforeAll before opening a BlackBox.");
  }
  return tenants;
}

const ownedBlackBoxes = new Set<BlackBox>();
const ownedStorages = new Set<TestStorage>();

/**
 * Starts one Tenants BlackBox over the storage of the tenants a test stands
 * in for.
 *
 * Every box is tracked so a suite's `afterEach` can close them with
 * {@link closeTenantsBlackBoxes}. So is the storage it keeps its data in.
 */
export async function tenantsBlackBox(tenantStorage: TenantStorage): Promise<BlackBox> {
  const kept = await TestStorages.singleTenant(typeRegistry);
  ownedStorages.add(kept);
  const context = tenantsModule().TenantsContext.create({ storage: tenantStorage });
  const box = await BlackBox.from(context, {
    storageFactory: await kept.open(),
    timeoutMs: 20_000,
    intervalMs: 20,
  });
  ownedBlackBoxes.add(box);
  return box;
}

/**
 * Closes and forgets every BlackBox opened through {@link tenantsBlackBox},
 * and deletes the data they kept.
 */
export async function closeTenantsBlackBoxes(): Promise<void> {
  await Promise.all([...ownedBlackBoxes].map((box) => box.close()));
  ownedBlackBoxes.clear();
  await Promise.all([...ownedStorages].map((storage) => storage.drop()));
  ownedStorages.clear();
}

/** Reads every current state of one projection type through the public client. */
export async function readAll<Schema extends GenMessage<Message>>(
  scope: BlackBoxScope,
  schema: Schema,
  queryId: string,
): Promise<MessageShape<Schema>[]> {
  const response = await scope.send(
    create(QuerySchema, {
      id: create(QueryIdSchema, { value: queryId }),
      target: create(TargetSchema, {
        type: TypeUrls.derive(schema),
        criterion: { case: "includeAll", value: true },
      }),
      context: testActorContext(),
    }),
  );
  return response.message.map(({ state }) => {
    const value = state === undefined ? undefined : AnyPacker.tryUnpack(state, schema);
    if (value === undefined) {
      throw new Error(`Expected a ${schema.typeName} query state.`);
    }
    return value;
  });
}
