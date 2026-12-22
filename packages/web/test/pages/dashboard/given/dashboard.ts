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
import { screen, within } from "@testing-library/react";
import { AccessGrantViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/** The length of a day, in milliseconds. */
const DAY = 86_400_000;

/** Builds as many grants as asked, each of two days that start in a number of days. */
export function grants(count: number, days: number) {
  const start = Date.now() + days * DAY;
  return Array.from({ length: count }, () =>
    create(AccessGrantViewSchema, {
      id: { uuid: crypto.randomUUID() },
      start: timestampFromDate(new Date(start)),
      end: timestampFromDate(new Date(start + 2 * DAY)),
    }),
  );
}

/** Builds as many requests as asked, each of a status. */
export function requests(count: number, status: AccessRequestStatus) {
  return Array.from({ length: count }, () =>
    create(AccessRequestViewSchema, { id: { uuid: crypto.randomUUID() }, status }),
  );
}

/** Lists the lines of a card of the dashboard, each as its link. */
export function linesOf(card: string) {
  const list = within(screen.getByRole("region", { name: new RegExp(`^${card}`, "u") }));
  return list.queryAllByRole("listitem").map((line) => within(line).getByRole("link"));
}

/** Lists the names of the things a card of the dashboard shows, with what follows each. */
export function namesIn(card: string) {
  return linesOf(card).map((line) => line.firstElementChild?.firstChild?.textContent);
}
