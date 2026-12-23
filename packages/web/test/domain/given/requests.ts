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
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/** Builds the moment a record holds. */
export function at(moment: string) {
  return timestampFromDate(new Date(moment));
}

/** Builds a first-time request for Read that lasts a number of seconds from the approval. */
export function requestFromApproval(seconds: number, status = AccessRequestStatus.PENDING) {
  return create(AccessRequestViewSchema, {
    id: { uuid: "request-1" },
    status,
    snapshot: {
      justification: "Run the migration.",
      kind: {
        case: "newRequest",
        value: {
          accessLevel: { name: "Read", rank: 1 },
          period: { kind: { case: "immediateDuration", value: { seconds: BigInt(seconds) } } },
        },
      },
    },
  });
}

/** Builds an extension request for a grant, until a proposed end. */
export function extensionUntil(end: string) {
  return create(AccessRequestViewSchema, {
    id: { uuid: "request-2" },
    status: AccessRequestStatus.PENDING,
    snapshot: {
      kind: {
        case: "extension",
        value: { grant: { uuid: "grant-1" }, proposedEnd: timestampFromDate(new Date(end)) },
      },
    },
  });
}
