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
import { renderHook } from "@testing-library/react";
import { AnyPacker } from "@spine-event-engine/core";
import { QueryResponseSchema } from "@spine-event-engine/proto/client";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { ResourceIdSchema } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import {
  ResourceCatalogItemSchema,
  type ResourceCatalogItem,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { MemberViews } from "../../../../src/api/views/member-views.js";
import { useLiveLists } from "../../../../src/api/views/use-live-lists.js";
import { ScriptedServer, connectedTo, settle } from "../../../given/scripted-server.js";
import { answerWith } from "./live-list.js";
import { JOHN_DOE, requestOf } from "./member-views.js";

/** The request of John Doe every page of the tests lists. */
export const REQUEST = "request";

/** Shows a page that lists the catalog and the requests of John Doe, over a server that says nothing yet. */
export async function opened() {
  const server = new ScriptedServer();
  const views = { catalog: MemberViews.catalog(), requests: MemberViews.requestsOf(JOHN_DOE) };
  const page = renderHook(() => useLiveLists(views), { wrapper: connectedTo(server.request) });
  await settle();
  const subscription = () => server.subscriptions.at(-1);
  /** Finds the last read of the catalog. */
  const lastRead = () =>
    server.reads.findLast((read) => read.kind === ResourceCatalogItemSchema.typeName);
  return {
    page,
    server,
    /** Lists the names of the resources the page shows. */
    names: () => page.result.current.lists.catalog.items?.map((resource) => resource.name),
    /** Turns the subscription on, for the first time or after a reconnect. */
    connect: () => settle(() => subscription()?.reach("connected")),
    /** Loses changes on the way. */
    loseChanges: () => settle(() => subscription()?.reach("gapPossible")),
    /** Stops the subscription for good. */
    stop: () => settle(() => subscription()?.fail()),
    /** Brings a resource as it is now. */
    bring: (resource: ResourceCatalogItem) =>
      settle(() => subscription()?.bring(ResourceCatalogItemSchema, resource)),
    /** Takes a resource out of the catalog. */
    drop: (uuid: string) =>
      settle(() =>
        subscription()?.drop(ResourceCatalogItemSchema, create(ResourceIdSchema, { uuid })),
      ),
    /** Answers the last read of the catalog. */
    answer: (...resources: readonly ResourceCatalogItem[]) =>
      settle(() => lastRead()?.resolve(answerWith(...resources))),
    /** Fails the last read of the catalog. */
    failRead: () => settle(() => lastRead()?.reject(new Error("The network is down."))),
  };
}

/** Shows a page that has read the catalog and the request of John Doe, with no read on its way. */
export async function listed(...resources: readonly ResourceCatalogItem[]) {
  const visit = await opened();
  await visit.connect();
  await visit.answer(...resources);
  await settle(() =>
    visit.server.reads
      .find((read) => read.kind === AccessRequestViewSchema.typeName)
      ?.resolve(requestsAnswer(requestOf(REQUEST, 10n))),
  );
  visit.server.reads.splice(0);
  return visit;
}

/** Builds the answer to the query of the requests of John Doe. */
function requestsAnswer(request: AccessRequestView) {
  return create(QueryResponseSchema, {
    message: [{ state: AnyPacker.pack(AccessRequestViewSchema, request) }],
  });
}
