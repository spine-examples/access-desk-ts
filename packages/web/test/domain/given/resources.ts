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
import { ResourceCatalogItemSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import type { Sensitivity } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/** Builds a resource of the catalog of a data-sensitivity classification. */
export function resourceOf(sensitivity: Sensitivity) {
  return create(ResourceCatalogItemSchema, {
    id: { uuid: "resource-1" },
    name: "Production database",
    policy: { sensitivity },
  });
}

/** Builds a resource open for requests that offers Read and Write, for seven days at most unless told otherwise. */
export function openResource(longest = 7 * 86_400) {
  return create(ResourceCatalogItemSchema, {
    id: { uuid: "resource-1" },
    name: "Production database",
    policy: {
      openForRequests: true,
      accessLevel: [
        { name: "Read", rank: 1, description: "Runs read-only queries." },
        { name: "Write", rank: 2, description: "Changes records." },
      ],
      maximumDuration: { seconds: BigInt(longest) },
    },
  });
}
