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

import { generateKeyPairSync } from "node:crypto";
import { create, type Message, type MessageShape } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { Client, event } from "@spine-event-engine/client-web";
import { AnyPacker } from "@spine-event-engine/core";
import { EmailAddressSchema, UserIdSchema } from "@spine-event-engine/proto";
import {
  QueryIdSchema,
  QuerySchema,
  TargetSchema,
  type Query,
} from "@spine-event-engine/proto/client";
import { type BoundedContext, SignalMetadata } from "@spine-event-engine/server";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { PersonViewSchema } from "@access-desk/identity-model/generated/accessdesk/identity/person/person_pb.js";
import {
  IdentityProvider,
  OrganizationRole,
} from "@access-desk/identity-model/generated/accessdesk/identity/values_pb.js";
import { CreateOrganizationSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/commands_pb.js";
import { RegisterMemberSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/member_registration_commands_pb.js";
import { TestStorages, type TestStorage } from "@access-desk/testing/storage";

import {
  give,
  givenServer,
  organizationView,
  stateOf,
  tenant as tenantOf,
  type Hosted,
} from "../../server/given/hosted.js";

// Imported from compiled output, like the contexts it assembles: vitest cannot
// execute the handler classes' standard decorators from raw TypeScript source.
type AppModule = typeof import("../../../dist/src/index.js");
type ProvidersModule = typeof import("../../../dist/src/gateway/providers.js");
type External = NonNullable<Parameters<AppModule["Gateway"]["start"]>[0]["external"]>;

/** The address of the page that calls the gateway. */
const ORIGIN = "http://app.test";
/** The page an outside identity provider sends people back to. */
export const CALLBACK = "https://app.test/signed-in";

/** The key the gateways of the tests sign sessions with. */
const SESSION_KEY = await sessionKey();

/** The email address of the application administrator of the tests. */
export const APPLICATION_ADMINISTRATOR = "ada@access-desk.example";

/**
 * Creates the key the gateways of the tests sign sessions with, as the
 * compiled gateway takes it.
 */
async function sessionKey(): Promise<import("../../../dist/src/index.js").SessionKey> {
  const app: AppModule = await import("../../../dist/src/index.js");
  const text = generateKeyPairSync("ec", { namedCurve: "P-256" })
    .privateKey.export({ type: "pkcs8", format: "der" })
    .toString("base64");
  const key = app.SessionKey.fromBase64(text);
  if (key === undefined) {
    throw new Error("A new P-256 key cannot be read back.");
  }
  return key;
}

/** The running application behind its gateway. */
export interface Running {
  /** The address the gateway listens at. */
  readonly url: string;
  /**
   * The Resources context of the application server, for seeding and for
   * reading what came of a request.
   */
  readonly resources: BoundedContext;
  /**
   * The Identity context of the application server, for seeding and for reading
   * what came of a request.
   */
  readonly identity: BoundedContext;
  /** The application server behind the gateway, with the storage it keeps its data in. */
  readonly hosted: Hosted;
}

/** The identity a browser acts as when it sends a Spine request through the gateway. */
export interface Acting {
  /** The token of the session the browser holds, when it holds one. */
  readonly token?: string;
  /** The person the browser says it acts for. */
  readonly person: string;
  /** The organization the request names, when it names one. */
  readonly organization?: string;
}

/** The programs a test has started and must stop, in the order it started them. */
const started: (() => Promise<void>)[] = [];

/** Has something stopped once the test is over. */
export function afterwards(stop: () => Promise<void>): void {
  started.push(stop);
}

/**
 * Stops every gateway a test started, with its application server and
 * whatever was opened against it. For a suite's `afterEach`.
 */
export async function stopGateways(): Promise<void> {
  // What was started last depends on what was started before it.
  for (const stop of started.splice(0).reverse()) {
    await stop();
  }
}

/**
 * Returns the identity providers a gateway of the tests signs people in
 * through: one, which confirms whatever the tests say.
 */
function fakeProviders(providers: ProvidersModule): External {
  return {
    fake: fakeProvider(
      IdentityProvider.GOOGLE,
      "https://provider.test",
      providers.ConfirmedIdentity,
    ),
  };
}

/**
 * Creates an identity provider that confirms `<subject>:<email>:<name>:<picture>`
 * codes, for the tests. A code without an email address stands for an account the
 * provider has verified no address for. The name and the picture may be left out.
 */
function fakeProvider(
  kind: IdentityProvider,
  issuer: string,
  identities: ProvidersModule["ConfirmedIdentity"],
): External[string] {
  return {
    callbackUri: CALLBACK,
    provider: {
      kind,
      label: "Fake",
      authorizationEndpoint: `${issuer}/authorize`,
      clientId: "access-desk-tests",
      scopes: ["openid"],
      provider: {
        issuer,
        exchangeAuthorizationCode({ code }) {
          const [subject = "", email = "", name = "", ...address] = code.split(":");
          const picture = address.join(":");
          return Promise.resolve(
            subject === "" || email === ""
              ? undefined
              : identities.of(
                  issuer,
                  subject,
                  email,
                  name === "" ? undefined : name,
                  picture === "" ? undefined : picture,
                ),
          );
        },
      },
    },
  };
}

/**
 * Registers an organization with its first organization administrator, as
 * the application administrator does, and waits until Identity shows the
 * organization administrator in the organization.
 */
async function givenOrganization(
  hosted: Hosted,
  name: string,
  administrator: string,
): Promise<void> {
  await give(
    hosted.resources,
    CreateOrganizationSchema,
    create(CreateOrganizationSchema, { id: organizationId(name), name }),
    { organization: organizationId(name) },
  );
  await give(
    hosted.resources,
    RegisterMemberSchema,
    create(RegisterMemberSchema, {
      id: { emailAddress: { value: administrator } },
      organization: organizationId(name),
      role: OrganizationRole.ADMINISTRATOR,
    }),
    { organization: organizationId(name) },
  );
  const listed = await eventually(
    () => organizationView(hosted, organizationId(name)),
    (view) => view?.member.some((member) => member.emailAddress?.value === administrator) ?? false,
  );
  const person = listed?.member.find(
    (member) => member.emailAddress?.value === administrator,
  )?.person;
  if (person === undefined) {
    throw new Error(`${administrator} was not added to ${name}.`);
  }
  const joined = await eventually(
    () => stateOf(hosted.identity.stand(), PersonViewSchema, person),
    (view) => view?.organization?.value === name,
  );
  if (joined?.organization?.value !== name) {
    throw new Error(`${administrator} did not join ${name}.`);
  }
}

/**
 * Starts the application behind a gateway.
 *
 * - The application server holds Acme, which added `noah@acme.example` as
 *   its organization administrator, and Globex, which added
 *   `olivia@acme.example`.
 * - The gateway signs people in through a fake identity provider, `fake`,
 *   standing for Google, and answers only {@link ORIGIN}.
 *
 * Both are stopped by {@link stopGateways}.
 */
export async function givenGateway(): Promise<Running> {
  const hosted = await givenServer();
  afterwards(() => hosted.stop());
  await givenOrganization(hosted, "acme", "noah@acme.example");
  await givenOrganization(hosted, "globex", "olivia@acme.example");
  const storage = await TestStorages.singleTenant();
  afterwards(() => storage.drop());
  return startGateway({ hosted, storage });
}

/**
 * Stops the gateway of a running application, and starts it again over what
 * it kept: the subscriptions people hold, and the sessions they ended. It
 * signs sessions with the same key. The application server keeps running.
 */
export async function restartGateway(running: Running): Promise<Running> {
  const gateway = gateways.get(running);
  if (gateway === undefined) {
    throw new Error("Start the gateway through givenGateway() to restart it.");
  }
  await gateway.close();
  return startGateway(gateway.kept);
}

/** The data a gateway of the tests keeps across its restarts. */
interface Kept {
  /** The application server behind the gateway. */
  readonly hosted: Hosted;
  /**
   * The storage of the subscriptions people hold, the sessions they ended, and
   * the sign-ins under way.
   */
  readonly storage: TestStorage;
}

/** The gateway in front of each running application, and what it keeps. */
const gateways = new WeakMap<Running, { readonly kept: Kept; close(): Promise<void> }>();

/** Starts a gateway in front of the application server, over what it keeps. */
async function startGateway(kept: Kept): Promise<Running> {
  const app: AppModule = await import("../../../dist/src/index.js");
  const providers: ProvidersModule = await import("../../../dist/src/gateway/providers.js");
  const gateway = await app.Gateway.start({
    backend: kept.hosted.url,
    origins: [ORIGIN],
    port: 0,
    external: fakeProviders(providers),
    sessionKey: SESSION_KEY,
    storage: await kept.storage.open(),
    applicationAdministrators: [create(EmailAddressSchema, { value: APPLICATION_ADMINISTRATOR })],
  });
  // The gateway and the application server are separate, so each is stopped.
  // Closing a gateway twice does nothing more.
  afterwards(() => gateway.close());
  const running = {
    url: gateway.url,
    resources: kept.hosted.resources,
    identity: kept.hosted.identity,
    hosted: kept.hosted,
  };
  gateways.set(running, { kept, close: () => gateway.close() });
  return running;
}

/** Builds the identifier of an organization of the tests, which is its name. */
export function organizationId(organization: string) {
  return create(OrganizationIdSchema, { value: organization });
}

/** Builds the tenant an organization of the tests keeps its state in. */
export function tenant(organization: string) {
  return tenantOf(organizationId(organization));
}

/** A JSON answer of the gateway. */
export interface Answered {
  /** The HTTP status. */
  readonly status: number;
  /** The JSON the answer carried, or nothing when it carried none. */
  readonly body: Record<string, unknown>;
}

/** Sends a body, as it is written, to a sign-in or session endpoint of the gateway. */
export function request(
  running: Running,
  path: string,
  body: string,
  by: { readonly token?: string | undefined; readonly origin?: string } = {},
): Promise<Response> {
  return fetch(`${running.url}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: by.origin ?? ORIGIN,
      ...(by.token === undefined ? {} : { authorization: `Bearer ${by.token}` }),
    },
    body,
  });
}

/** Calls a sign-in or session endpoint of the gateway from the application's page. */
export async function call(
  running: Running,
  path: string,
  body: object = {},
  token?: string,
  origin: string = ORIGIN,
): Promise<Answered> {
  const response = await request(running, path, JSON.stringify(body), { token, origin });
  const text = await response.text();
  return {
    status: response.status,
    body: text === "" ? {} : (JSON.parse(text) as Record<string, unknown>),
  };
}

/** Creates the Spine client a browser sends commands, queries, and subscriptions with. */
export function browserClient(running: Running, as: Acting) {
  return Client.forGrpcWeb(running.url, {
    ...(as.organization === undefined ? {} : { tenant: as.organization }),
    onRequestMetadata: () => ({
      origin: ORIGIN,
      ...(as.token === undefined ? {} : { authorization: `Bearer ${as.token}` }),
    }),
  });
}

/** Sends a command through the gateway. */
export async function post<Schema extends GenMessage<Message>>(
  running: Running,
  as: Acting,
  schema: Schema,
  command: MessageShape<Schema>,
): Promise<string> {
  const client = browserClient(running, as);
  try {
    return (await client.onBehalfOf(as.person).post(schema, command)).kind;
  } catch (error) {
    return error instanceof Error ? `refused: ${error.message}` : "refused";
  } finally {
    await client.close();
  }
}

/**
 * Sends a command through the gateway as a page does, watching how it ends.
 *
 * Answers with the name of the event or rejection the command ended with, or
 * `undefined` when nothing came within fifteen seconds. An answer that starts
 * with `refused` says that the gateway refused the subscription or the command.
 */
export async function postAndWatch<Schema extends GenMessage<Message>>(
  running: Running,
  as: Acting,
  schema: Schema,
  command: MessageShape<Schema>,
  outcomes: readonly [GenMessage<Message>, ...GenMessage<Message>[]],
): Promise<string | undefined> {
  const client = browserClient(running, as);
  const received: string[] = [];
  try {
    const watched = event(...outcomes).observe((outcome) => {
      received.push(outcome.$typeName.split(".").pop() ?? "");
    });
    const posted = await client
      .onBehalfOf(as.person)
      .postAndSubscribe(schema, command, [watched], { activationTimeoutMs: 5_000 });
    if (posted.kind !== "accepted") {
      return "refused";
    }
    const [first] = await eventually(
      () => Promise.resolve(received),
      (names) => names.length > 0,
    );
    return first;
  } catch (error) {
    return error instanceof Error ? `refused: ${error.message}` : "refused";
  } finally {
    await client.close();
  }
}

/** The request for read models the browser client takes. */
export type Asking = Parameters<
  ReturnType<ReturnType<typeof Client.forGrpcWeb>["onBehalfOf"]>["send"]
>[0];

/** Asks for everything there is of one kind of read model, naming nobody. */
export function everything(
  schema: GenMessage<Message>,
  as: { readonly person: string; readonly organization: string },
): Query {
  return create(QuerySchema, {
    id: create(QueryIdSchema, { value: `all-${crypto.randomUUID()}` }),
    target: create(TargetSchema, {
      type: schema.typeName,
      criterion: { case: "includeAll", value: true },
    }),
    context: new SignalMetadata().actorContext({
      actor: create(UserIdSchema, { value: as.person }),
      tenantId: tenant(as.organization),
    }),
  });
}

/** Reads read models through the gateway as the browser client does. */
export async function read<Schema extends GenMessage<Message>>(
  running: Running,
  as: Acting,
  schema: Schema,
  asking: Asking,
): Promise<MessageShape<Schema>[] | "refused"> {
  const client = browserClient(running, as);
  try {
    const response = await client.onBehalfOf(as.person).send(asking);
    return response.message.flatMap(({ state }) => {
      const view = state === undefined ? undefined : AnyPacker.tryUnpack(state, schema);
      return view === undefined ? [] : [view];
    });
  } catch {
    return "refused";
  } finally {
    await client.close();
  }
}

/** Reads until the value is accepted, for outcomes that become visible later. */
export async function eventually<Value>(
  read: () => Promise<Value>,
  accept: (value: Value) => boolean,
  patienceMs = 15_000,
): Promise<Value> {
  const deadline = Date.now() + patienceMs;
  for (;;) {
    const value = await read();
    if (accept(value) || Date.now() >= deadline) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
