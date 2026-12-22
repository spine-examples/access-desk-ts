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

import { create, type Message } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { timestampFromDate, type Any } from "@bufbuild/protobuf/wkt";
import { AnyPacker } from "@spine-event-engine/core";
import { QueryResponseSchema } from "@spine-event-engine/proto/client";
import {
  AccessGrantViewSchema,
  type AccessGrantView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import {
  ResourceCatalogItemSchema,
  type ResourceCatalogItem,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { openResource } from "../../domain/given/resources.js";
import { ScriptedServer, settle } from "../../given/scripted-server.js";
import { openOver } from "./workspace.js";

/** The resource of the grants and the requests of a test. */
export const RESOURCE = openResource();

/** The ID of the resource. */
const RESOURCE_ID = RESOURCE.id?.uuid ?? "";

/** The length of a day, in milliseconds. */
const DAY = 86_400_000;

/** Finds the moment a number of days from now, in the past when the number is below zero. */
export function inDays(days: number) {
  return new Date(Date.now() + days * DAY);
}

/** Builds a grant of an access level from one day to another, each counted from now, changed as a test asks. */
export function grantOf(
  level: string,
  from: number,
  to: number,
  change: Partial<AccessGrantView> = {},
): AccessGrantView {
  const grant = create(AccessGrantViewSchema, {
    id: { uuid: crypto.randomUUID() },
    resource: { uuid: RESOURCE_ID },
    accessLevel: { name: level },
    start: timestampFromDate(inDays(from)),
    end: timestampFromDate(inDays(to)),
  });
  return { ...grant, ...change };
}

/** Builds an open request for a day of an access level, changed as a test asks. */
export function requestOf(
  level: string,
  change: Partial<AccessRequestView> = {},
): AccessRequestView {
  const request = create(AccessRequestViewSchema, {
    id: { uuid: crypto.randomUUID() },
    resource: { uuid: RESOURCE_ID },
    status: AccessRequestStatus.PENDING,
    snapshot: {
      kind: {
        case: "newRequest",
        value: {
          accessLevel: { name: level },
          period: { kind: { case: "immediateDuration", value: { seconds: 86_400n } } },
        },
      },
    },
  });
  return { ...request, ...change };
}

/** Builds an open request to extend a grant to a day counted from now. */
export function extensionOf(grant: AccessGrantView, to: number): AccessRequestView {
  return create(AccessRequestViewSchema, {
    id: { uuid: crypto.randomUUID() },
    resource: { uuid: RESOURCE_ID },
    status: AccessRequestStatus.PENDING,
    snapshot: {
      kind: {
        case: "extension",
        value: {
          grant: { uuid: grant.id?.uuid ?? "" },
          proposedEnd: timestampFromDate(inDays(to)),
        },
      },
    },
  });
}

/** The records the lists of a member hold. */
interface Records {
  /** The resources of the organization. */
  readonly resources?: readonly ResourceCatalogItem[];
  /** The grants the member holds. */
  readonly grants?: readonly AccessGrantView[];
  /** The requests the member made. */
  readonly requests?: readonly AccessRequestView[];
}

/**
 * Opens a page of the application as a member whose lists hold some records, and waits until they are read.
 *
 * Returns the server the page talks to.
 */
export async function openHolding(
  page: string,
  { resources = [], grants = [], requests = [] }: Records,
) {
  const states = new Map([
    packed(ResourceCatalogItemSchema, resources),
    packed(AccessGrantViewSchema, grants),
    packed(AccessRequestViewSchema, requests),
  ]);
  const server = new ScriptedServer();
  await openOver(server.request, page);
  await settle(() => server.subscriptions[0]?.reach("connected"));
  await settle(() => {
    for (const read of server.reads) {
      const message = (states.get(read.kind ?? "") ?? []).map((state) => ({ state }));
      read.resolve(create(QueryResponseSchema, { message }));
    }
  });
  return server;
}

/** Packs the records of a kind for the answer to a read, under the name of the kind. */
function packed<Kind extends Message>(
  schema: GenMessage<Kind>,
  records: readonly Kind[],
): [string, readonly Any[]] {
  return [schema.typeName, records.map((record) => AnyPacker.pack(schema, record))];
}
