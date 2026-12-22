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
import { AnyPacker } from "@spine-event-engine/core";
import { QueryResponseSchema } from "@spine-event-engine/proto/client";
import { PersonIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  AccessGrantViewSchema,
  type AccessGrantView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { LiveLists, type LiveItem, type LiveList } from "../../../../src/api/views/live-list.js";
import { MemberViews } from "../../../../src/api/views/member-views.js";

/** The ID of the member who reads the views. */
export const JOHN_DOE = create(PersonIdSchema, { uuid: "a0000000-0000-4000-8000-000000000001" });

/** Builds a request submitted at a second. */
export function requestOf(name: string, second: bigint) {
  return create(AccessRequestViewSchema, {
    id: { uuid: name },
    whenSubmitted: { seconds: second },
  });
}

/** Builds a grant that ends at a second. */
export function grantUntil(name: string, second: bigint) {
  return create(AccessGrantViewSchema, { id: { uuid: name }, end: { seconds: second } });
}

/** Lists the names of requests in the order a member sees them. */
export function requestsInOrder(...requests: readonly AccessRequestView[]) {
  const answer = create(QueryResponseSchema, {
    message: requests.map((request) => ({
      state: AnyPacker.pack(AccessRequestViewSchema, request),
    })),
  });
  return LiveLists.itemsOf(MemberViews.requestsOf(JOHN_DOE), answer).map(
    (request) => request.id?.uuid,
  );
}

/** Lists the names of grants in the order a member sees them. */
export function grantsInOrder(...grants: readonly AccessGrantView[]) {
  const answer = create(QueryResponseSchema, {
    message: grants.map((grant) => ({ state: AnyPacker.pack(AccessGrantViewSchema, grant) })),
  });
  return LiveLists.itemsOf(MemberViews.grantsOf(JOHN_DOE), answer).map((grant) => grant.id?.uuid);
}

/** Reads the condition the changes of a list meet. */
export function conditionOf<Item extends LiveItem>({ condition }: LiveList<Item>) {
  return condition === undefined
    ? undefined
    : { column: condition.field.name, value: condition.value };
}

/** Reads the only condition the query of a list sets, on a person. */
export function queriedBy<Item extends LiveItem>({ query }: LiveList<Item>) {
  const criterion = query.target?.criterion;
  if (criterion?.case !== "filters") {
    return undefined;
  }
  const [only] = criterion.value.filter.flatMap((composite) => composite.filter);
  return {
    column: only?.fieldPath?.fieldName.join("."),
    value: AnyPacker.tryUnpack(only?.value, PersonIdSchema),
  };
}
