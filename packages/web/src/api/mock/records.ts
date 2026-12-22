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

import { fromJson, type JsonValue } from "@bufbuild/protobuf";
import {
  AccessGrantViewSchema,
  type AccessGrantView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import {
  OrganizationViewSchema,
  type OrganizationView,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import {
  ResourceCatalogItemSchema,
  type ResourceCatalogItem,
} from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import catalog from "./answers/resource-catalog-john-doe.json" with { type: "json" };
import grants from "./answers/access-grants-john-doe.json" with { type: "json" };
import organization from "./answers/organization-john-doe.json" with { type: "json" };
import requests from "./answers/access-requests-john-doe.json" with { type: "json" };

/** The made-up records the mock of the Access Desk API starts with. */
export interface MockRecordSet {
  /** The organization the records belong to. */
  readonly organization: OrganizationView;
  /** The resources of the organization. */
  readonly catalog: readonly ResourceCatalogItem[];
  /** The requests for access John Doe made. */
  readonly requests: readonly AccessRequestView[];
  /** The grants of access John Doe holds. */
  readonly grants: readonly AccessGrantView[];
}

/** The moment the answers in the `answers` folder are written for. */
const WRITTEN_FOR = Date.parse("2026-12-22T09:00:00Z");

/** A moment, as the answers write it. */
const MOMENT = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/u;

/** The made-up records of Acme Corp and of John Doe, a member of it. */
export const MockRecords = {
  /**
   * Reads the records from the answers in the `answers` folder.
   *
   * The moments of the records are moved on by the time that passed since the
   * answers were written, so access that ends in two days always does.
   *
   * @param now The current moment.
   * @returns The organization, its resources, and the requests and grants of John Doe.
   */
  of(now: Date): MockRecordSet {
    const passed = now.getTime() - WRITTEN_FOR;
    return {
      organization: fromJson(OrganizationViewSchema, organization),
      catalog: catalog.map((item) => fromJson(ResourceCatalogItemSchema, item)),
      requests: requests.map((request) =>
        fromJson(AccessRequestViewSchema, movedOn(request, passed)),
      ),
      grants: grants.map((grant) => fromJson(AccessGrantViewSchema, movedOn(grant, passed))),
    };
  },
};

/** Moves the moments of a record on by a time, in milliseconds. */
function movedOn(record: object, time: number): JsonValue {
  return JSON.parse(JSON.stringify(record), (_name, value: unknown) =>
    typeof value === "string" && MOMENT.test(value)
      ? new Date(Date.parse(value) + time).toISOString()
      : value,
  ) as JsonValue;
}
