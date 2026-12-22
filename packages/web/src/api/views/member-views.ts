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

import { eq } from "@spine-event-engine/client-web";
import type { Query } from "@spine-event-engine/proto/client";
import type {
  OrganizationId,
  PersonId,
} from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  AccessGrantViewSchema,
  type AccessGrantView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { AccessGrantViewQuery } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_query.js";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestViewQuery } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_query.js";
import { OrganizationViewQuery } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_query.js";
import {
  ResourceCatalogItemSchema,
  type ResourceCatalogItem,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { ResourceCatalogItemQuery } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_query.js";
import type { LiveList } from "./live-list.js";

/** The read models a member reads, and the queries of them. */
export const MemberViews = {
  /** Describes the catalog of the resources of the organization, by name. */
  catalog(): LiveList<ResourceCatalogItem> {
    return {
      schema: ResourceCatalogItemSchema,
      query: ResourceCatalogItemQuery.create().build().build(),
      compare: (left, right) => left.name.localeCompare(right.name),
    };
  },

  /** Describes the requests for access a person made, the last submitted first. */
  requestsOf(person: PersonId): LiveList<AccessRequestView> {
    return {
      schema: AccessRequestViewSchema,
      query: AccessRequestViewQuery.create().requester().is(person).build().build(),
      condition: eq(AccessRequestViewSchema.field.requester, person),
      compare: (left, right) =>
        Number((right.whenSubmitted?.seconds ?? 0n) - (left.whenSubmitted?.seconds ?? 0n)),
    };
  },

  /** Describes the grants of access a person holds, the soonest to end first. */
  grantsOf(person: PersonId): LiveList<AccessGrantView> {
    return {
      schema: AccessGrantViewSchema,
      query: AccessGrantViewQuery.create().grantee().is(person).build().build(),
      condition: eq(AccessGrantViewSchema.field.grantee, person),
      compare: (left, right) => Number((left.end?.seconds ?? 0n) - (right.end?.seconds ?? 0n)),
    };
  },

  /** Builds the query of the organization a member works in, with its members. */
  organization(organization: OrganizationId): Query {
    return OrganizationViewQuery.create().byId(organization).build().build();
  },
};
