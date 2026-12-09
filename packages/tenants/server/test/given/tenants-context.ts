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
import { SignalMetadata, type TenantIndex } from "@spine-event-engine/server";
import { type ActorContext, UserIdSchema } from "@spine-event-engine/proto";
import { BlackBox } from "@spine-event-engine/testing";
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
type TenantProvisioning = import("../../dist/src/index.js").TenantProvisioning;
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

/** A Tenants BlackBox, with the tenant index its context lists the tenants in. */
export interface TenantsBox {
  readonly box: BlackBox;
  readonly index: TenantIndex;
}

const ownedIndexes = new Set<TenantIndex>();
const ownedBlackBoxes = new Set<BlackBox>();
const ownedStorages = new Set<TestStorage>();

/**
 * Starts one Tenants BlackBox over the provisioning of the tenants a test
 * stands in for, with the tenant index of the context in the storage of the box.
 *
 * Every box is tracked so a suite's `afterEach` can close them with
 * {@link closeTenantsBlackBoxes}. So are its index and the storage it keeps
 * its data in.
 */
export async function tenantsBlackBox(provisioning: TenantProvisioning): Promise<TenantsBox> {
  const kept = await TestStorages.singleTenant(typeRegistry);
  ownedStorages.add(kept);
  const storageFactory = await kept.open();
  const { context, index } = await tenantsModule().TenantsContext.create({
    storage: storageFactory,
    provisioning,
  });
  ownedIndexes.add(index);
  const box = await BlackBox.from(context, { storageFactory, timeoutMs: 20_000, intervalMs: 20 });
  ownedBlackBoxes.add(box);
  return { box, index };
}

/**
 * Closes and forgets every BlackBox opened through {@link tenantsBlackBox},
 * and deletes the data they kept.
 */
export async function closeTenantsBlackBoxes(): Promise<void> {
  await Promise.all([...ownedIndexes].map((index) => index.close()));
  ownedIndexes.clear();
  await Promise.all([...ownedBlackBoxes].map((box) => box.close()));
  ownedBlackBoxes.clear();
  await Promise.all([...ownedStorages].map((storage) => storage.drop()));
  ownedStorages.clear();
}
