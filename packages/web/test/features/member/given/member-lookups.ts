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
import { AccessGrantViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/** The resource of the grants and the requests of a test. */
export const RESOURCE = "resource-1";

/** Builds a request for new access to a resource. */
export function newAccess(id: string, resource = RESOURCE) {
  return create(AccessRequestViewSchema, {
    id: { uuid: id },
    resource: { uuid: resource },
    status: AccessRequestStatus.PENDING,
    snapshot: { kind: { case: "newRequest", value: {} } },
  });
}

/** Builds a request to extend a grant. */
export function extensionOf(grant: string, id: string, status = AccessRequestStatus.PENDING) {
  return create(AccessRequestViewSchema, {
    id: { uuid: id },
    resource: { uuid: RESOURCE },
    status,
    snapshot: { kind: { case: "extension", value: { grant: { uuid: grant } } } },
  });
}

/** Builds a grant a request gave, and other requests extended. */
export function grantBy(request: string, id: string, extensions: readonly string[] = []) {
  return create(AccessGrantViewSchema, {
    id: { uuid: id },
    resource: { uuid: RESOURCE },
    request: { uuid: request },
    extension: extensions.map((uuid) => ({ uuid })),
  });
}
