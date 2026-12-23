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
import { Requests } from "../../domain/requests.js";
import type { CatalogValue, MyGrantsValue } from "./member-context.js";

/** The names a grant or a request takes from the other records of the member. */
export const RecordNames = {
  /** Names the resource of a grant or a request, or `A resource` while the catalog does not list it. */
  resourceName(catalog: CatalogValue, record: AccessGrantView | AccessRequestView): string {
    return catalog.byId.get(record.resource?.uuid ?? "")?.name ?? "A resource";
  },

  /**
   * Names the access level a request asks for, or the level of the grant an extension request extends.
   *
   * @param request the request
   * @param grants the member's grants
   * @returns the name of the level, or `undefined` while the grant an extension extends is not known
   */
  levelOf(request: AccessRequestView, grants: MyGrantsValue): string | undefined {
    return (
      Requests.levelOf(request) ??
      grants.byId.get(Requests.extendedGrant(request) ?? "")?.accessLevel?.name
    );
  },
};
