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
import { within } from "@testing-library/react";
import {
  AccessGrantViewSchema,
  type AccessGrantView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import {
  AccessRequestViewSchema,
  type AccessRequestView,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { openResource } from "../../../domain/given/resources.js";

/** The resource of the grants and the requests of a test. */
export const RESOURCE = openResource();

/** The ID of the resource. */
const RESOURCE_ID = RESOURCE.id?.uuid ?? "";

/** The length of a day, in milliseconds. */
const DAY = 86_400_000;

/** Finds the moment a number of days from now, in the past when the number is below zero. */
export function inDays(days: number) {
  return new Date(Date.now() + days * DAY);
}

/** Builds a grant of an access level from one day to another, each counted from now, changed as a test asks. */
export function grantOf(
  level: string,
  from: number,
  to: number,
  change: Partial<AccessGrantView> = {},
): AccessGrantView {
  const grant = create(AccessGrantViewSchema, {
    id: { uuid: crypto.randomUUID() },
    resource: { uuid: RESOURCE_ID },
    accessLevel: { name: level },
    start: timestampFromDate(inDays(from)),
    end: timestampFromDate(inDays(to)),
  });
  return { ...grant, ...change };
}

/** Builds an open request for a day of an access level, changed as a test asks. */
export function requestOf(
  level: string,
  change: Partial<AccessRequestView> = {},
): AccessRequestView {
  const request = create(AccessRequestViewSchema, {
    id: { uuid: crypto.randomUUID() },
    resource: { uuid: RESOURCE_ID },
    status: AccessRequestStatus.PENDING,
    snapshot: {
      kind: {
        case: "newRequest",
        value: {
          accessLevel: { name: level },
          period: { kind: { case: "immediateDuration", value: { seconds: 86_400n } } },
        },
      },
    },
  });
  return { ...request, ...change };
}

/** Builds an open request to extend a grant to a day counted from now. */
export function extensionOf(grant: AccessGrantView, to: number): AccessRequestView {
  return create(AccessRequestViewSchema, {
    id: { uuid: crypto.randomUUID() },
    resource: { uuid: RESOURCE_ID },
    status: AccessRequestStatus.PENDING,
    snapshot: {
      kind: {
        case: "extension",
        value: {
          grant: { uuid: grant.id?.uuid ?? "" },
          proposedEnd: timestampFromDate(inDays(to)),
        },
      },
    },
  });
}

/** Lists the badges in a part of the page, each by its words and its hint. */
export function badgesIn(part: HTMLElement) {
  return [...part.querySelectorAll("[aria-describedby]")].map((badge) => ({
    words: badge.textContent,
    hint: document.getElementById(badge.getAttribute("aria-describedby") ?? "")?.textContent,
  }));
}

/** Lists the lines of a part of a panel, each by its text. */
export function linesIn(part: HTMLElement, title: string) {
  const heading = within(part).getByRole("heading", { name: title });
  const section = heading.closest("section") ?? part;
  return within(section)
    .getAllByRole("listitem")
    .map((line) => line.textContent);
}
