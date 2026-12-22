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
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { Grants } from "../../domain/grants.js";
import { Moments, Timestamps } from "../../domain/time.js";
import { useMyGrants, useNow } from "../../features/member/member-context.js";
import { UnreadList } from "../../features/member/unread-list.js";
import { List } from "../../ui/list/list.js";
import { PageSection } from "../../ui/page/page-section.js";
import { StatusLine } from "../../ui/status/status-line.js";
import { DashboardGrantItem } from "./dashboard-grant-item.js";

/** The number of active grants the dashboard lists, those that end first. */
const ENDING = 4;

/**
 * Shows the active access that ends first, with the time left and the share of it that passed.
 *
 * The heading counts the active access and leads to it. Each grant leads
 * to its details.
 */
export function EndingSoonCard(): ReactElement {
  const { items, failed } = useMyGrants();
  const now = useNow();
  const active = (items ?? [])
    .filter((grant) => Grants.stateOf(grant, now) === "active")
    .toSorted((left, right) => Timestamps.secondsOf(left.end) - Timestamps.secondsOf(right.end));
  return (
    <PageSection
      title="Ending soon"
      count={
        items === undefined
          ? undefined
          : { value: active.length, spoken: `${String(active.length)} active` }
      }
      action={
        <Link to="/access?status=Active" aria-label="All active access">
          All
        </Link>
      }
    >
      {items === undefined ? (
        <UnreadList list="grants" failed={failed} />
      ) : active.length === 0 ? (
        <NoActiveAccess scheduled={items.some((grant) => Grants.stateOf(grant, now) === "later")} />
      ) : (
        <List>
          {active.slice(0, ENDING).map((grant) => (
            <DashboardGrantItem
              key={grant.id?.uuid ?? ""}
              grant={grant}
              detail={endOf(grant, now)}
            />
          ))}
        </List>
      )}
    </PageSection>
  );
}

/** The props of the line in place of the active access. */
interface NoActiveAccessProps {
  /** Whether the member holds scheduled access. */
  readonly scheduled: boolean;
}

/** Says that no access is active, and leads a member who holds none at all to the catalog. */
function NoActiveAccess({ scheduled }: NoActiveAccessProps): ReactElement {
  return (
    <StatusLine>
      {scheduled ? (
        "No access is active now."
      ) : (
        <>
          You have no active or scheduled access. Find a resource in the{" "}
          <Link to="/catalog">Catalog</Link> to request it.
        </>
      )}
    </StatusLine>
  );
}

/** Names the end of a grant, such as `Until 24 Dec, 22:03`, or nothing while it has none. */
function endOf(grant: AccessGrantView, now: Date): string | undefined {
  const end = Timestamps.toDate(grant.end);
  return end === undefined ? undefined : `Until ${Moments.inSentence(end, now)}`;
}
