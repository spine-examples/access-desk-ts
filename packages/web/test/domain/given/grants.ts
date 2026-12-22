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
import { AccessGrantViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";

/** Builds a grant from its start to its end, revoked if asked. */
export function grant(start: string, end: string, revoked = false) {
  return create(AccessGrantViewSchema, {
    id: { uuid: "grant-1" },
    accessLevel: { name: "Read", rank: 1 },
    start: timestampFromDate(new Date(start)),
    end: timestampFromDate(new Date(end)),
    revoked,
  });
}
