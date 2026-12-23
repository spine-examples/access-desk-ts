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

import type { ReactElement } from "react";
import { Link } from "react-router";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Requests } from "../../domain/requests.js";
import { Timestamps } from "../../domain/time.js";
import {
  useMyRequests,
  useNow,
  usePeople,
  type People,
} from "../../features/member/member-context.js";
import { List } from "../../ui/list/list.js";
import { PageSection } from "../../ui/page/page-section.js";
import { DashboardRequestItem } from "./dashboard-request-item.js";

/** The number of finished requests the dashboard lists, those that finished last. */
const FINISHED = 2;

/**
 * Shows the requests that finished last, with who finished each and when, or nothing while none finished.
 *
 * The heading leads to the history of the requests. Each request leads to
 * its details there.
 */
export function RecentlyFinishedCard(): ReactElement | null {
  const { items } = useMyRequests();
  const people = usePeople();
  const now = useNow();
  const finished = Requests.latestFirst(
    (items ?? []).filter((request) => !Requests.isOpen(request.status)),
  );
  return finished.length === 0 ? null : (
    <PageSection
      title="Recently finished"
      action={
        <Link to="/requests/history" aria-label="All finished requests">
          All
        </Link>
      }
    >
      <List>
        {finished.slice(0, FINISHED).map((request) => (
          <DashboardRequestItem
            key={request.id?.uuid ?? ""}
            request={request}
            detail={endOf(request, people, now)}
          />
        ))}
      </List>
    </PageSection>
  );
}

/**
 * Names who finished a request and when, such as `jane.roe@acme.example, 17 Dec, 18:29`.
 *
 * A decided request names the manager, and a canceled one the member. Any
 * other names only the moment.
 */
function endOf(request: AccessRequestView, people: People, now: Date): string {
  const by =
    request.status === AccessRequestStatus.CANCELED
      ? "You canceled it"
      : Requests.decidedBy(request, people);
  return [by, Timestamps.format(Requests.updated(request), now)]
    .filter((part) => part !== undefined)
    .join(", ");
}
