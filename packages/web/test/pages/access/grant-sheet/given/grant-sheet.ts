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

import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { fireEvent, within } from "@testing-library/react";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { inDays } from "../../../../app/given/records.js";
import { fillIn } from "../../../../app/given/workspace.js";
import { openResource } from "../../../../domain/given/resources.js";
import { settle } from "../../../../given/scripted-server.js";

/** The ID of the grant of John Doe to the staging cluster, which may last longer and whose extension waits for a manager. */
export const STAGING_CLUSTER_GRANT = "c0000000-0000-4000-8000-000000000003";

/** Fills the form that extends a grant by days. */
export async function extendBy(form: HTMLElement, days: string) {
  await fillIn(form, "Extend by unit", "days");
  await settle(() => {
    fireEvent.change(within(form).getByRole("spinbutton"), { target: { value: days } });
  });
  await fillIn(form, /Justification/u, "The invoices take longer.");
}

/** Builds the resource of the grants of a test, closed for requests. */
export function closedResource() {
  const resource = openResource();
  if (resource.policy !== undefined) {
    resource.policy.openForRequests = false;
  }
  return resource;
}

/** Changes a request to one sent a number of days from now that reached a status. */
export function sentOn(
  days: number,
  request: AccessRequestView,
  status: AccessRequestStatus,
): AccessRequestView {
  return { ...request, status, whenSubmitted: timestampFromDate(inDays(days)) };
}
