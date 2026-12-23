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

import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import {
  Sensitivity,
  type AccessLevel,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Durations } from "./time.js";

/** The data-sensitivity classification of a resource, as the pages show it. */
export interface Classification {
  /** The name of the class. */
  readonly label: string;
  /** The sensitivity of the data the class stands for. */
  readonly sensitivity: Sensitivity;
  /** The class explained in words. */
  readonly meaning: string;
}

/** Each data-sensitivity classification of a resource. */
const SENSITIVITY: Readonly<Record<Sensitivity, Classification | undefined>> = {
  [Sensitivity.S_UNSPECIFIED]: undefined,
  [Sensitivity.INTERNAL]: {
    label: "Internal",
    sensitivity: Sensitivity.INTERNAL,
    meaning: "Information for everyone in the organization. The least sensitive class.",
  },
  [Sensitivity.RESTRICTED]: {
    label: "Restricted",
    sensitivity: Sensitivity.RESTRICTED,
    meaning: "Information for the people whose work needs it. More sensitive than Internal.",
  },
  [Sensitivity.CONFIDENTIAL]: {
    label: "Confidential",
    sensitivity: Sensitivity.CONFIDENTIAL,
    meaning: "Information for a few named people. The most sensitive class.",
  },
};

/** The resources of the catalog, as the pages show them. */
export const Resources = {
  /** Finds the data-sensitivity classification of a resource, or nothing if it was not set. */
  classification(item: ResourceCatalogItem): Classification | undefined {
    return SENSITIVITY[item.policy?.sensitivity ?? Sensitivity.S_UNSPECIFIED];
  },

  /** Lists the access levels a resource offers, from the weakest. */
  levels(item: ResourceCatalogItem): readonly AccessLevel[] {
    return [...(item.policy?.accessLevel ?? [])].sort((left, right) => left.rank - right.rank);
  },

  /** Finds the longest access a resource allows, extensions included, in seconds, or nothing if it sets none. */
  longestSeconds(item: ResourceCatalogItem): number | undefined {
    const seconds = Number(item.policy?.maximumDuration?.seconds ?? 0n);
    return seconds > 0 ? seconds : undefined;
  },

  /** Names the longest access a resource allows, extensions included. */
  longest(item: ResourceCatalogItem): string {
    return Durations.label(item.policy?.maximumDuration?.seconds ?? 0n);
  },
};
