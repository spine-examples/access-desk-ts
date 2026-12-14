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
import { Time, type TimeProvider } from "@spine-event-engine/core/time";
import {
  Application,
  EnvironmentType,
  ServerEnvironment,
  SignalMetadata,
  type BoundedContext,
} from "@spine-event-engine/server";
import { type ActorContext, TenantIdSchema, UserIdSchema } from "@spine-event-engine/proto";
import {
  CompositeFilter_CompositeOperator,
  Filter_Operator,
  QueryIdSchema,
  QuerySchema,
  TargetSchema,
  type Query,
  type Target,
} from "@spine-event-engine/proto/client";
import { BlackBox, type BlackBoxScope } from "@spine-event-engine/testing";
import { TestStorages, type TestStorage } from "@access-desk/testing/storage";
import { MemberClaimedSchema } from "@access-desk/identity-model/generated/accessdesk/identity/membership/events_pb.js";
import { MemberClaimedByOtherOrganizationSchema } from "@access-desk/identity-model/generated/accessdesk/identity/membership/rejections_pb.js";

import {
  OrganizationSourceReadingError,
  type Memberships,
  type OrganizationSourceReader,
} from "../../dist/src/index.js";
import {
  OrganizationSourceSchema,
  type ImportedOrganization,
  type OrganizationSource,
  type OrganizationSourceReadingFailure,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

// The organization is a separate tenant, so its id doubles as the tenant.
export const organizationId = "acme";
export const actor = "resources-user";

const signalMetadata = new SignalMetadata();

/** Builds the tenant the organization keeps its state in. */
export function tenant() {
  return create(TenantIdSchema, { kind: { case: "value", value: organizationId } });
}

/** Builds the actor context for reads and subscriptions in the organization's tenant. */
export function testActorContext(): ActorContext {
  return signalMetadata.actorContext({
    actor: create(UserIdSchema, { value: actor }),
    tenantId: tenant(),
  });
}

// Imported from compiled output: vitest cannot execute the handler classes'
// standard decorators from raw TypeScript source.
type ResourcesModule = typeof import("../../dist/src/index.js");
let resources: ResourcesModule | undefined;

/** Loads the compiled Resources context once, for a suite's `beforeAll`. */
export async function loadResourcesContext(): Promise<void> {
  resources = await import("../../dist/src/index.js");
}

function loaded(): ResourcesModule {
  if (resources === undefined) {
    throw new Error("Call loadResourcesContext() in beforeAll before opening a BlackBox.");
  }
  return resources;
}

/** A person an organization claimed as a member, by their email address. */
interface Claimed {
  readonly organization: string;
  readonly person: string;
}

/**
 * The memberships, standing in for the Identity bounded context.
 *
 * A person belongs to the first organization that claims them, and is the
 * person {@link memberships.personOf} gives.
 */
export const memberships = {
  /** The people claimed so far, by address in lower case, each with their organization. */
  claimed: new Map<string, Claimed>(),
  /** The number of times a person was claimed. */
  claims: 0,
  /**
   * The addresses whose claim fails, as when the Identity bounded context does
   * not answer in time.
   */
  failing: new Set<string>(),

  /** Gives the person an email address names: `person-` and the address. */
  personOf(email: string): string {
    return `person-${email.trim().toLowerCase()}`;
  },

  /** Makes an email address belong to another organization before a test adds it. */
  belongTo(email: string, organization: string): void {
    const address = email.trim().toLowerCase();
    memberships.claimed.set(address, { organization, person: memberships.personOf(address) });
  },
};

/** The stand-in for the Identity bounded context, as the Resources bounded context asks it. */
const standIn: Memberships = {
  claim: (command) => {
    memberships.claims += 1;
    const address = (command.id?.emailAddress?.value ?? "").trim().toLowerCase();
    const organization = command.organization?.value ?? "";
    if (memberships.failing.has(address)) {
      return Promise.reject(
        new Error(
          `The Identity bounded context did not claim the person under ${address} as a member in time.`,
        ),
      );
    }
    const held = memberships.claimed.get(address);
    if (held !== undefined && held.organization !== organization) {
      return Promise.resolve(
        create(MemberClaimedByOtherOrganizationSchema, {
          id: command.id,
          organization: command.organization,
        }),
      );
    }
    const person = held?.person ?? memberships.personOf(address);
    memberships.claimed.set(address, { organization, person });
    return Promise.resolve(
      create(MemberClaimedSchema, {
        id: command.id,
        person: { uuid: person },
        organization: command.organization,
      }),
    );
  },
};

/** The answer of a reading of an outside system: the organization, or the reason it could not be read. */
type SourceAnswer = ImportedOrganization | OrganizationSourceReadingFailure;

/**
 * The outside system the tests import from, standing in for Google Workspace.
 *
 * A reading answers what the system holds for the access, and keeps the access.
 */
export const outsideSystem = {
  /** The answers of the readings, by the access token each is read with. */
  answers: new Map<string, SourceAnswer>(),
  /** The access tokens the system was read with, in order. */
  readWith: [] as string[],
};

/** The number of accesses the tests made up so far. */
let accesses = 0;

/**
 * Makes up the outside system to import from, with an access whose reading
 * answers an organization, or fails for a reason.
 */
export function sourceAnswering(answer: SourceAnswer): OrganizationSource {
  accesses += 1;
  const accessToken = `access-${String(accesses)}`;
  outsideSystem.answers.set(accessToken, answer);
  return create(OrganizationSourceSchema, {
    kind: { case: "googleWorkspace", value: { accessToken } },
  });
}

/** The stand-in for the reader of Google Workspace, as the Resources bounded context reads it. */
const readerStandIn: OrganizationSourceReader = {
  kind: "googleWorkspace",
  read: ({ accessToken }) => {
    outsideSystem.readWith.push(accessToken);
    const answer = outsideSystem.answers.get(accessToken);
    if (answer === undefined) {
      return Promise.reject(new Error(`The test gave no answer to the access ${accessToken}.`));
    }
    return typeof answer === "number"
      ? Promise.reject(new OrganizationSourceReadingError(answer))
      : Promise.resolve(answer);
  },
};

const ownedBlackBoxes = new Set<BlackBox>();
const ownedApplications = new Set<Application>();
const ownedStorages = new Set<TestStorage>();
const storages = new WeakMap<BlackBox, TestStorage>();

/**
 * Starts one Resources BlackBox bound to the organization's tenant.
 *
 * Every box is tracked so a suite's `afterEach` can close them with
 * {@link closeResourcesBlackBoxes}. So is the storage it keeps its data in.
 */
export async function resourcesBlackBox(
  clock?: TimeProvider,
  storage?: TestStorage,
): Promise<BlackBox> {
  if (clock !== undefined) {
    Time.setProvider(clock);
  }
  const kept = storage ?? (await TestStorages.multitenant([tenant()]));
  ownedStorages.add(kept);
  // Grant flows cross several entities before a read model settles, so waits
  // get generous headroom; they still return as soon as the outcome is visible.
  const box = await BlackBox.from(
    loaded().ResourcesContext.create({
      memberships: standIn,
      organizationSourceReaders: [readerStandIn],
    }),
    {
      tenant: organizationId,
      storageFactory: await kept.open(),
      timeoutMs: 20_000,
      intervalMs: 20,
    },
  );
  ownedBlackBoxes.add(box);
  storages.set(box, kept);
  return box;
}

/**
 * Builds the Resources context in an application of the test's own, with the
 * tenant of the organization registered, for a test that posts an event as the context
 * itself records one. A BlackBox does not give out its context.
 *
 * The application is closed by {@link closeResourcesBlackBoxes}.
 */
export async function builtResources(clock?: TimeProvider): Promise<BoundedContext> {
  if (clock !== undefined) {
    Time.setProvider(clock);
  }
  const kept = await TestStorages.multitenant([tenant()]);
  ownedStorages.add(kept);
  const storageFactory = await kept.open();
  const environment = ServerEnvironment.newBuilder()
    .under(EnvironmentType.Local, (settings) => {
      settings.use({ storageFactory });
    })
    .build();
  const application = await Application.newBuilder()
    .setServerEnvironment(environment)
    .add(
      loaded().ResourcesContext.create({
        memberships: standIn,
        organizationSourceReaders: [readerStandIn],
      }),
    )
    .build();
  ownedApplications.add(application);
  await application.tenantIndex().keep(tenant());
  const [context] = application.contexts();
  if (context === undefined) {
    throw new Error("The application was built without the Resources context.");
  }
  return context;
}

/** Finds the storage a BlackBox keeps its data in, for opening it again. */
export function storageOf(box: BlackBox): TestStorage {
  const storage = storages.get(box);
  if (storage === undefined) {
    throw new Error("Open the BlackBox through resourcesBlackBox() to reach its storage.");
  }
  return storage;
}

/**
 * Closes and forgets every BlackBox opened through {@link resourcesBlackBox}
 * and every context built through {@link builtResources}, deletes the data
 * they kept, and puts the system clock back.
 */
export async function closeResourcesBlackBoxes(): Promise<void> {
  await Promise.all([...ownedBlackBoxes].map((box) => box.close()));
  ownedBlackBoxes.clear();
  await Promise.all([...ownedApplications].map((application) => application.close()));
  ownedApplications.clear();
  await Promise.all([...ownedStorages].map((storage) => storage.drop()));
  ownedStorages.clear();
  memberships.claimed.clear();
  memberships.claims = 0;
  memberships.failing.clear();
  outsideSystem.answers.clear();
  outsideSystem.readWith.length = 0;
  accesses = 0;
  Time.resetProvider();
}

// Builds a query for one entity type in the organization's tenant.
function query(target: Target, queryId: string): Query {
  return create(QuerySchema, {
    id: create(QueryIdSchema, { value: queryId }),
    target,
    context: testActorContext(),
  });
}

// Builds an include-all query for one entity type in the organization's tenant.
function includeAll(schema: GenMessage<Message>, queryId: string): Query {
  return query(
    create(TargetSchema, {
      type: TypeUrls.derive(schema),
      criterion: { case: "includeAll", value: true },
    }),
    queryId,
  );
}

// Unpacks the entity states a query returned.
function statesOf<Schema extends GenMessage<Message>>(
  schema: Schema,
  states: readonly { state?: Parameters<typeof AnyPacker.tryUnpack>[0] | undefined }[],
): MessageShape<Schema>[] {
  return states.map(({ state }) => {
    const value = state === undefined ? undefined : AnyPacker.tryUnpack(state, schema);
    if (value === undefined) {
      throw new Error(`Expected a ${schema.typeName} query state.`);
    }
    return value;
  });
}

/** Reads every current state of one entity type through the public client. */
export async function readAll<Schema extends GenMessage<Message>>(
  scope: BlackBoxScope,
  schema: Schema,
  queryId: string,
): Promise<MessageShape<Schema>[]> {
  const response = await scope.send(includeAll(schema, queryId));
  return statesOf(schema, response.message);
}

/** Reads the projection states whose column equals a value, through the public client. */
export async function readWhere<
  Schema extends GenMessage<Message>,
  ValueSchema extends GenMessage<Message>,
>(
  scope: BlackBoxScope,
  schema: Schema,
  queryId: string,
  column: string,
  valueSchema: ValueSchema,
  value: MessageShape<ValueSchema>,
): Promise<MessageShape<Schema>[]> {
  const target = create(TargetSchema, {
    type: TypeUrls.derive(schema),
    criterion: {
      case: "filters",
      value: {
        filter: [
          {
            operator: CompositeFilter_CompositeOperator.ALL,
            filter: [
              {
                fieldPath: { fieldName: [column] },
                value: AnyPacker.pack(valueSchema, value),
                operator: Filter_Operator.EQUAL,
              },
            ],
          },
        ],
      },
    },
  });
  const response = await scope.send(query(target, queryId));
  return statesOf(schema, response.message);
}
