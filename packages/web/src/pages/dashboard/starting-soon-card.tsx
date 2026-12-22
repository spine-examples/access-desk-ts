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
import { Grants } from "../../domain/grants.js";
import { Timestamps } from "../../domain/time.js";
import { useMyGrants, useNow } from "../../features/member/member-context.js";
import { List } from "../../ui/list/list.js";
import { PageSection } from "../../ui/page/page-section.js";
import { DashboardGrantItem } from "./dashboard-grant-item.js";

/** The number of scheduled grants the dashboard lists, those that start first. */
const STARTING = 3;

/**
 * Shows the scheduled access that starts first, with the time before it starts, or nothing without such access.
 *
 * The heading counts the scheduled access and leads to it. Each grant leads
 * to its details.
 */
export function StartingSoonCard(): ReactElement | null {
  const { items } = useMyGrants();
  const now = useNow();
  const later = (items ?? [])
    .filter((grant) => Grants.stateOf(grant, now) === "later")
    .toSorted(
      (left, right) => Timestamps.secondsOf(left.start) - Timestamps.secondsOf(right.start),
    );
  return later.length === 0 ? null : (
    <PageSection
      title="Starting soon"
      count={{ value: later.length, spoken: `${String(later.length)} scheduled` }}
      action={
        <Link to="/access?status=Scheduled" aria-label="All scheduled access">
          All
        </Link>
      }
    >
      <List>
        {later.slice(0, STARTING).map((grant) => (
          <DashboardGrantItem
            key={grant.id?.uuid ?? ""}
            grant={grant}
            detail={Grants.periodOf(grant, now)}
          />
        ))}
      </List>
    </PageSection>
  );
}
