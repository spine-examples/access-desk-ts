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
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { Requests } from "../../domain/requests.js";

/** The ways to find a resource of the organization. */
export interface CatalogLookups {
  /** The resources, by their identifiers. */
  readonly byId: ReadonlyMap<string, ResourceCatalogItem>;
}

/** The ways to find a request of the member. */
export interface RequestLookups {
  /** The requests, by their identifiers. */
  readonly byId: ReadonlyMap<string, AccessRequestView>;
  /** The requests for each resource, by the identifier of the resource. */
  readonly byResource: ReadonlyMap<string, readonly AccessRequestView[]>;
  /** The extension requests for each grant, by the identifier of the grant. */
  readonly extensionsByGrant: ReadonlyMap<string, readonly AccessRequestView[]>;
  /**
   * The extension request for each grant that still waits for a check or a
   * decision, by the identifier of the grant.
   */
  readonly openExtensionByGrant: ReadonlyMap<string, AccessRequestView>;
}

/** The ways to find a grant of the member. */
export interface GrantLookups {
  /** The grants, by their identifiers. */
  readonly byId: ReadonlyMap<string, AccessGrantView>;
  /** The grants for each resource, by the identifier of the resource. */
  readonly byResource: ReadonlyMap<string, readonly AccessGrantView[]>;
  /** The grant each request gave or extended, by the identifier of the request. */
  readonly byRequest: ReadonlyMap<string, AccessGrantView>;
}

/** The lookups the pages find the records of a member with, empty until the records are read. */
export const MemberLookups = {
  /** Builds the lookups of the resources of the organization. */
  ofCatalog(items: readonly ResourceCatalogItem[] = []): CatalogLookups {
    return { byId: firstByKeys(items, (item) => [item.id?.uuid]) };
  },

  /** Builds the lookups of the member's requests, each list in the order of the requests. */
  ofRequests(items: readonly AccessRequestView[] = []): RequestLookups {
    const extensions = items.filter((request) => Requests.isExtension(request));
    const open = extensions.filter((request) => Requests.isOpen(request.status));
    return {
      byId: firstByKeys(items, (request) => [request.id?.uuid]),
      byResource: Map.groupBy(items, (request) => request.resource?.uuid ?? ""),
      extensionsByGrant: Map.groupBy(
        extensions,
        (request) => Requests.extendedGrant(request) ?? "",
      ),
      openExtensionByGrant: firstByKeys(open, (request) => [Requests.extendedGrant(request)]),
    };
  },

  /** Builds the lookups of the member's grants, each list in the order of the grants. */
  ofGrants(items: readonly AccessGrantView[] = []): GrantLookups {
    return {
      byId: firstByKeys(items, (grant) => [grant.id?.uuid]),
      byResource: Map.groupBy(items, (grant) => grant.resource?.uuid ?? ""),
      byRequest: firstByKeys(items, (grant) =>
        [grant.request, ...grant.extension].map((request) => request?.uuid),
      ),
    };
  },
};

/** Builds a lookup of items by the keys of each, the first item of a key kept. */
function firstByKeys<Item>(
  items: readonly Item[],
  keysOf: (item: Item) => readonly (string | undefined)[],
): ReadonlyMap<string, Item> {
  const found = new Map<string, Item>();
  for (const item of items) {
    for (const key of keysOf(item)) {
      if (key !== undefined && !found.has(key)) {
        found.set(key, item);
      }
    }
  }
  return found;
}
