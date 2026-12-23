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
import { timestampDate, timestampFromDate, type Timestamp } from "@bufbuild/protobuf/wkt";
import {
  BrowserSession,
  event,
  type Client,
  type ClientRequest,
} from "@spine-event-engine/client-web";
import { AnyPacker } from "@spine-event-engine/core";
import { TopicSchema } from "@spine-event-engine/proto/client";
import { PersonIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import {
  CancelAccessRequestSchema,
  SubmitAccessExtensionRequestSchema,
  SubmitAccessRequestSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import { AccessPeriodSchema } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import type { CommandKind, Outcomes } from "../../../../src/api/commands/command.js";
import { MockApi, type MockAccessDeskApi } from "../../../../src/api/mock/mock-api.js";
import type { MockPace } from "../../../../src/api/mock/pace.js";
import type { LiveItem, LiveList } from "../../../../src/api/views/live-list.js";
import { MemberViews } from "../../../../src/api/views/member-views.js";

/** The ID of the organization of the mock. */
export const ORGANIZATION = "acme-corp";

/** The ID of John Doe, whom the mock signs in. */
export const JOHN_DOE = "a0000000-0000-4000-8000-000000000001";

/** The ID of the organization administrator who manages the design library. */
export const RICHARD_ROE = "a0000000-0000-4000-8000-000000000003";

/** The ID of the resource John Doe waits for a decision on. */
export const ANALYTICS_WAREHOUSE = "b0000000-0000-4000-8000-000000000002";

/** The ID of the resource John Doe holds a grant of 60 days out of 90 to. */
export const SOURCE_REPOSITORIES = "b0000000-0000-4000-8000-000000000004";

/** The ID of the resource John Doe waits for an extension of a grant to. */
export const STAGING_CLUSTER = "b0000000-0000-4000-8000-000000000005";

/** The ID of the resource closed for requests. */
export const PAYROLL_RECORDS = "b0000000-0000-4000-8000-000000000007";

/** The ID of the resource John Doe holds no grant to and waits for no decision on. */
export const DESIGN_LIBRARY = "b0000000-0000-4000-8000-000000000008";

/** The ID of the grant of John Doe to the source repositories. */
export const SOURCE_REPOSITORIES_GRANT = "c0000000-0000-4000-8000-000000000002";

/** The ID of the grant of John Doe to the staging cluster, which may last longer and whose extension waits for a manager. */
export const STAGING_CLUSTER_GRANT = "c0000000-0000-4000-8000-000000000003";

/** The ID of the pending request of John Doe for the analytics warehouse. */
export const PENDING_REQUEST = "c0000000-0000-4000-8000-000000000001";

/** The pauses that leave the requests undecided while a test runs. */
const NO_DECISIONS: MockPace = { answer: 0, step: 0, decision: 3_600_000 };

/** The pauses that let a manager approve a request as soon as it is pending. */
export const QUICK_DECISIONS: MockPace = { answer: 0, step: 0, decision: 0 };

/** A visit of John Doe to the mock. */
interface Visit {
  readonly api: MockAccessDeskApi;
  readonly client: Client;
  readonly request: ClientRequest;
}

const visits: Visit[] = [];

/** Starts the mock, and connects to it on behalf of John Doe. */
export function visitMock(pace: MockPace = NO_DECISIONS): Visit {
  const api = MockApi.start(pace);
  const client = api.client(
    ORGANIZATION,
    BrowserSession.bearer({ token: "mock-session.john-doe" }),
  );
  const visit = { api, client, request: client.onBehalfOf(JOHN_DOE) };
  visits.push(visit);
  return visit;
}

/** Closes the clients and stops the mocks the visits started. */
export async function closeVisits() {
  for (const visit of visits.splice(0)) {
    await visit.client.close();
    visit.api.close();
  }
}

/** Asks a route of the mock, with the token of a session if there is one. */
export function ask(api: MockAccessDeskApi, path: string, token?: string) {
  return api.fetch(path, {
    method: "POST",
    headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
  });
}

/** Signs in to the mock as a page does, and reads whom it offers and who the session stands for. */
export async function signIn(api: MockAccessDeskApi) {
  const options = (await (await ask(api, "/auth/options")).json()) as {
    external: { label: string }[];
  };
  const issued = (await (await ask(api, "/auth/external/complete")).json()) as { token: string };
  return {
    offered: options.external.map((provider) => provider.label),
    session: (await (await ask(api, "/auth/session", issued.token)).json()) as unknown,
  };
}

/** Reads the items of a list. */
async function itemsOf<Item extends LiveItem>(visit: Visit, list: LiveList<Item>) {
  const response = await visit.request.send(list.query);
  return response.message.flatMap((entry) => {
    const item = AnyPacker.tryUnpack(entry.state, list.schema);
    return item === undefined ? [] : [item];
  });
}

/** Reads the resources of the organization. */
export function catalogOf(visit: Visit) {
  return itemsOf(visit, MemberViews.catalog());
}

/** Reads the requests John Doe made. */
export function requestsOf(visit: Visit) {
  return itemsOf(visit, MemberViews.requestsOf(create(PersonIdSchema, { uuid: JOHN_DOE })));
}

/** Reads the grants John Doe holds. */
export function grantsOf(visit: Visit) {
  return itemsOf(visit, MemberViews.grantsOf(create(PersonIdSchema, { uuid: JOHN_DOE })));
}

/** Reads a request John Doe made. */
export async function requestOf(visit: Visit, id: string | undefined) {
  return (await requestsOf(visit)).find((request) => request.id?.uuid === id);
}

/** Reads a grant John Doe holds. */
export async function grantOf(visit: Visit, id: string | undefined) {
  return (await grantsOf(visit)).find((grant) => grant.id?.uuid === id);
}

/** Reads a moment of a record, in milliseconds since the epoch. */
export function timeOf(moment: Timestamp | undefined) {
  return moment === undefined ? NaN : timestampDate(moment).getTime();
}

/** Sends a command as the page sends it, and waits for the event or rejection it ends with. */
export function outcomeOf<Schema extends GenMessage<Message>, Ends extends Outcomes>(
  visit: Visit,
  kind: CommandKind<Schema, Ends>,
  command: MessageShape<Schema>,
) {
  return new Promise<Message>((resolve, reject) => {
    visit.request
      .postAndSubscribe(
        kind.schema,
        command,
        [
          event(...kind.outcomes).observe((outcome) => {
            resolve(outcome);
          }),
        ],
        { activationTimeoutMs: 5_000 },
      )
      .then((result) => {
        if (result.kind === "refused") {
          reject(new Error("The mock did not accept the command."));
        }
      }, reject);
  });
}

/** Watches the requests of John Doe while an act runs, and reads the first change it brings. */
export async function firstChangeOfRequests(visit: Visit, act: () => Promise<unknown>) {
  const view = MemberViews.requestsOf(create(PersonIdSchema, { uuid: JOHN_DOE }));
  const target = view.query.target;
  const subscription = await visit.request.createSubscription(
    create(TopicSchema, {
      id: { value: "requests" },
      target: target === undefined ? [] : [target],
    }),
    { kind: "entity", queryOnReconnect: () => view.query },
  );
  await subscription.activate();
  await act();
  for await (const delivery of subscription.updates) {
    if (delivery.kind !== "update" || delivery.update.update.case !== "entityUpdates") {
      continue;
    }
    const change = delivery.update.update.value.update[0];
    if (change?.kind.case === "state") {
      await subscription.cancel();
      return AnyPacker.unpack(change.kind.value, AccessRequestViewSchema);
    }
  }
  throw new Error("The subscription ended before any change.");
}

/** Builds a request of John Doe for a level of access that lasts days from the approval. */
export function submission(resource: string, level: string, rank: number, days: number) {
  return create(SubmitAccessRequestSchema, {
    id: { uuid: crypto.randomUUID() },
    requester: { uuid: JOHN_DOE },
    resource: { uuid: resource },
    accessLevel: { name: level, rank },
    justification: "Checks the mock.",
    period: {
      kind: { case: "immediateDuration", value: { seconds: BigInt(days * 86_400) } },
    },
  });
}

/** Builds a request of John Doe to view the design library from a start to an end. */
export function scheduledSubmission(start: Date, end: Date) {
  const request = submission(DESIGN_LIBRARY, "Viewer", 1, 1);
  request.period = create(AccessPeriodSchema, {
    kind: {
      case: "scheduled",
      value: { start: timestampFromDate(start), end: timestampFromDate(end) },
    },
  });
  return request;
}

/** Builds a request of John Doe to extend a grant by days. */
export function extension(grant: string, resource: string, days: number) {
  return create(SubmitAccessExtensionRequestSchema, {
    id: { uuid: crypto.randomUUID() },
    requester: { uuid: JOHN_DOE },
    grant: { uuid: grant },
    resource: { uuid: resource },
    duration: { seconds: BigInt(days * 86_400) },
    justification: "Checks the mock.",
  });
}

/** Builds the cancellation of a request. */
export function cancellation(id: string) {
  return create(CancelAccessRequestSchema, { id: { uuid: id } });
}
