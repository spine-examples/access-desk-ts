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
import { Requests } from "../../domain/requests.js";
import { useMyRequests, useNow } from "../../features/member/member-context.js";
import { UnreadList } from "../../features/member/unread-list.js";
import { List } from "../../ui/list/list.js";
import { PageSection } from "../../ui/page/page-section.js";
import { StatusLine } from "../../ui/status/status-line.js";
import { DashboardRequestItem } from "./dashboard-request-item.js";

/** The number of open requests the dashboard lists, those that changed last. */
const OPEN = 5;

/**
 * Shows the open requests that changed last, with where each stands.
 *
 * The heading counts the open requests and leads to them. Each request
 * leads to its details.
 */
export function OpenRequestsCard(): ReactElement {
  const { items, failed } = useMyRequests();
  const now = useNow();
  const open = Requests.latestFirst(
    (items ?? []).filter((request) => Requests.isOpen(request.status)),
  );
  return (
    <PageSection
      title="Open requests"
      count={
        items === undefined
          ? undefined
          : { value: open.length, spoken: `${String(open.length)} open` }
      }
      action={
        <Link to="/requests" aria-label="All open requests">
          All
        </Link>
      }
    >
      {items === undefined ? (
        <UnreadList list="requests" failed={failed} />
      ) : open.length === 0 ? (
        <StatusLine>
          {items.length === 0 ? "You have no requests yet." : "No request is open."} Find a resource
          in the <Link to="/catalog">Catalog</Link> to request access.
        </StatusLine>
      ) : (
        <List>
          {open.slice(0, OPEN).map((request) => (
            <DashboardRequestItem
              key={request.id?.uuid ?? ""}
              request={request}
              detail={Requests.timeOf(request, now)}
            />
          ))}
        </List>
      )}
    </PageSection>
  );
}
