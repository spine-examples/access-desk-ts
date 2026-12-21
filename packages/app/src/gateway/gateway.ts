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
import {
  PersistentTokenRevocations,
  SignedSessions,
  type AuthenticatedPrincipal,
  type AuthorizedRequestContext,
  type IncomingRequest,
} from "@spine-event-engine/auth";
import { Time } from "@spine-event-engine/core/time";
import { TenantIdSchema, UserIdSchema, type EmailAddress } from "@spine-event-engine/proto";
import { BrowserServer, DurableSubscriptionBindings } from "@spine-event-engine/server/browser";
import { StorageGroup, type StorageFactory } from "@spine-event-engine/storage";
import { Closing } from "../closing.js";
import { ServerConnection } from "../server/client.js";
import { AccessDesk } from "./access-desk.js";
import { Policy } from "./policy.js";
import { routing } from "./routes/route.js";
import {
  googleAccessRoutes,
  type GoogleWorkspaceAuthorization,
} from "./routes/google-access-routes.js";
import { sessionRoutes } from "./routes/session-routes.js";
import { signInRoutes, type ExternalSignIn } from "./routes/sign-in-routes.js";
import type { SessionKey } from "./session-key.js";

/** The lifetime of a session. */
const SESSION_SECONDS = 8 * 60 * 60; // 8 hours.

/**
 * The time after its expiry a token is still taken for, as clocks may differ
 * a little.
 */
const CLOCK_SKEW_SECONDS = 60;

/** The issuer of the sessions, as written in every token. */
const ISSUER = "access-desk-gateway";

/** The audience of the sessions, as written in every token. */
const AUDIENCE = "access-desk";

/** The storage group the sessions people ended are kept in. */
const ENDED = new StorageGroup("ended-sessions");

/** The largest request or answer the gateway passes, in bytes. */
const MESSAGE_BYTES_LIMIT = 4 * 1024 * 1024; // 4 MiB.

/** The largest subscription request and subscription definition the gateway takes, in bytes. */
const SUBSCRIPTION_BYTES_LIMIT = 1024 * 1024; // 1 MiB.

/** The updates of one subscription that may wait for the browser, by count and by size. */
const WAITING_UPDATES_LIMIT = { maxMessages: 64, maxBytes: 1024 * 1024 };

/** The number of clients and subscriptions the gateway starts on the application server at once. */
const STARTS_AT_ONCE = 8;

/** The time the gateway waits for the application server to cancel a subscription. */
const CANCELLATION_TIMEOUT_MS = 1_000;

/**
 * The operations on one subscription that may wait, and the time an operation
 * and the stop of the gateway may take.
 */
const SUBSCRIPTION_OPERATION_LIMITS = {
  pendingOperationLimit: 1,
  operationTimeoutMs: 30_000,
  shutdownTimeoutMs: 1_000,
};

/** The setup of the gateway. */
export interface GatewayOptions {
  /** The address of the application server. */
  readonly backend: string;
  /** The addresses of the pages that may call the gateway. */
  readonly origins: readonly string[];
  /** The address to listen on. The loopback address when left out. */
  readonly host?: string;
  /** The port to listen on. Zero picks a free one. */
  readonly port: number;
  /** The identity providers people sign in through, such as Google, by key. */
  readonly external: Readonly<Record<string, ExternalSignIn>>;
  /** The P-256 private key the gateway signs sessions with. */
  readonly sessionKey: SessionKey;
  /** The storage the gateway keeps its data in, so it outlasts a restart. */
  readonly storage: StorageFactory;
  /**
   * The email addresses of the application administrators, who create
   * organizations and register their first organization administrators.
   */
  readonly applicationAdministrators: readonly EmailAddress[];
  /**
   * The authorization a person of an organization gives at Google for the
   * import of the organization to read its Google Workspace.
   */
  readonly googleWorkspace?: GoogleWorkspaceAuthorization;
}

/** A running gateway. */
export interface Gateway {
  /** The address the gateway listens at. */
  readonly url: string;
  /** Stops the gateway. The application server keeps running. */
  close(): Promise<void>;
}

/** Starts the gateway. */
export const Gateway = {
  /**
   * Starts the gateway, the only way from a browser to the application.
   *
   * A person signs in, and works in the organization they belong to. Only a
   * person who belongs to one may give commands and read, and only within it.
   *
   * The gateway decides who is acting and where, from the session it issued. It
   * refuses a request that names another person or another organization, and
   * every command only the application itself may give.
   *
   * An application administrator signs in like anybody else, and names the
   * organization they act in with each request. A request that names none
   * works with the tenants.
   *
   * @param options The setup of the gateway.
   * @returns The running gateway.
   */
  async start(options: GatewayOptions): Promise<Gateway> {
    const server = new ServerConnection(() => options.backend);
    const desk = new AccessDesk(server);
    const administrators = new Set(
      options.applicationAdministrators.map((address) => address.value.toLowerCase()),
    );
    const origins = [...options.origins];
    const subscriptions = new DurableSubscriptionBindings({
      storageFactory: options.storage,
      namespace: "access-desk-gateway",
      nextId: () => crypto.randomUUID(),
      cleanup: () => Promise.resolve(),
      limits: SUBSCRIPTION_OPERATION_LIMITS,
    });
    const ended = await PersistentTokenRevocations.create({
      storageFactory: options.storage,
      group: ENDED,
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const sessions = new SignedSessions({
      issuer: ISSUER,
      audience: AUDIENCE,
      activeKey: options.sessionKey.signing(),
      revocation: ended,
      clock: { now: () => Time.currentTimeMillis() },
      ttlSeconds: SESSION_SECONDS,
      clockSkewSeconds: CLOCK_SKEW_SECONDS,
    });
    const route = routing(origins, sessions);
    const signIn = await signInRoutes(route, desk, sessions, options.external, options.storage);
    const allows = Policy.authorization(desk, administrators);

    const running = await BrowserServer.open(undefined, {
      backend: { baseUrl: options.backend },
      forwarding: "trusted-network",
      bindings: subscriptions,
      host: options.host ?? "127.0.0.1",
      port: options.port,
      readMaxBytes: MESSAGE_BYTES_LIMIT,
      writeMaxBytes: MESSAGE_BYTES_LIMIT,
      subscriptionLimits: {
        maxRequestBytes: SUBSCRIPTION_BYTES_LIMIT,
        maxBackendEnvelopeBytes: SUBSCRIPTION_BYTES_LIMIT,
      },
      subscriptionRelay: WAITING_UPDATES_LIMIT,
      maxConcurrentStarts: STARTS_AT_ONCE,
      childCleanupTimeoutMs: CANCELLATION_TIMEOUT_MS,
      origins,
      authRoutes: [
        ...signIn.routes,
        ...sessionRoutes(route, desk, sessions, ended, administrators),
        ...(options.googleWorkspace === undefined
          ? []
          : googleAccessRoutes(route, options.googleWorkspace)),
      ],
      clock: { now: () => Time.currentTime() },
      sessions,
      authorize: allows,
      contexts: {
        resolve: (principal, request, clock) =>
          Promise.resolve(trusted(administrators, principal, request, clock.now())),
        resolveContext: (principal, clock) =>
          Promise.resolve(trusted(administrators, principal, undefined, clock.now())),
      },
    });
    let closing: Promise<void> | undefined;
    return {
      url: running.baseUrl,
      close: () => (closing ??= Closing.inOrder(signIn, running, server, sessions, ended)),
    };
  },
};

/**
 * Builds the context of a request from its session.
 *
 * The context names the signed-in person as the actor, and the organization
 * they belong to as the tenant. For an application administrator, it names
 * the organization the request acts in. A request about the tenants names no
 * organization, so it gets no tenant.
 *
 * @param administrators The email addresses of the application
 *   administrators, in lower case.
 * @param principal The person the session belongs to.
 * @param request The request, or `undefined` when only the session is asked
 *   about.
 * @param timestamp The time the request was received.
 * @returns The actor, the tenant when there is one, and the timestamp.
 */
function trusted(
  administrators: ReadonlySet<string>,
  principal: AuthenticatedPrincipal,
  request: IncomingRequest | undefined,
  timestamp: ReturnType<typeof Time.currentTime>,
): AuthorizedRequestContext {
  const { email, organization: own } = principal.attributes ?? {};
  const organization =
    request !== undefined && Policy.administersApplication(administrators, email)
      ? Policy.organizationNamed(request)?.value
      : own;
  return {
    actor: create(UserIdSchema, { value: principal.id }),
    ...(organization === undefined
      ? {}
      : { tenant: create(TenantIdSchema, { kind: { case: "value", value: organization } }) }),
    timestamp,
  };
}
