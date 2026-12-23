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
import {
  ResourceCatalogItemSchema,
  type ResourceCatalogItem,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { MemberViews } from "../../../../src/api/views/member-views.js";

/** The ID of the analytics warehouse. */
export const WAREHOUSE = "b0000000-0000-4000-8000-000000000001";

/** The ID of the design library. */
export const LIBRARY = "b0000000-0000-4000-8000-000000000002";

/** The ID of the source repositories. */
export const REPOSITORIES = "b0000000-0000-4000-8000-000000000003";

/** The list of the resources of the catalog, by name. */
export function catalog() {
  return MemberViews.catalog();
}

/** Builds a resource of the catalog. */
export function item(uuid: string, name: string) {
  return create(ResourceCatalogItemSchema, { id: { uuid }, name });
}

/** Builds the answer to the query of the catalog, with the resources in the order given. */
export function answerWith(...items: readonly ResourceCatalogItem[]) {
  return create(QueryResponseSchema, {
    message: items.map((resource) => ({
      state: AnyPacker.pack(ResourceCatalogItemSchema, resource),
    })),
  });
}
