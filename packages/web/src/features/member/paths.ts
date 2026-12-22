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

import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { Grants } from "../../domain/grants.js";
import { Requests } from "../../domain/requests.js";

/** The addresses of the pages that show a request or a grant, on the page that lists it. */
export const Paths = {
  /** Builds the address of a request: on My requests while it is open, in their history once it ended. */
  request(request: AccessRequestView): string {
    const id = request.id?.uuid ?? "";
    return Requests.isOpen(request.status)
      ? `/requests?request=${id}`
      : `/requests/history?request=${id}`;
  },

  /** Builds the address of a grant: on My access while it gives access now or later, in its history once it ended. */
  grant(grant: AccessGrantView, now: Date): string {
    const page = Grants.hasEnded(grant, now) ? "/access/history" : "/access";
    return `${page}?grant=${grant.id?.uuid ?? ""}`;
  },
};
