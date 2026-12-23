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
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { Grants } from "../../domain/grants.js";
import { Timestamps } from "../../domain/time.js";
import { GrantStateBadge } from "../../features/grants/grant-state-badge.js";
import { GrantTimeBar, GrantTimeWords, GrantTiming } from "../../features/grants/grant-timing.js";
import { useCatalog, useNow, type CatalogValue } from "../../features/member/member-context.js";
import { RecordNames } from "../../features/member/record-names.js";
import { MarkedText } from "../../ui/filters/marked-text.js";
import { RecordsTable } from "../../ui/table/records-table.js";
import type { TableColumn, TableOrder, TablePhoneRow } from "../../ui/table/table-column.js";

/** The lists of grants: those that give access now or later, and the history of those that ended. */
export type GrantListing = "current" | "history";

/**
 * The seconds added to the start of a scheduled grant when grants are sorted by their time.
 *
 * The active grants come first, by their end, and the scheduled ones after them, by their start.
 */
const SCHEDULED_AFTER = 1e12;

/** The order the current access starts in: the grants that changed last first, by the column of the time. */
const LATEST_CHANGES_FIRST: TableOrder = { column: "updated", descending: true };

/** The order the history starts in: the grants that ended last first, by the column of the end. */
const LATEST_ENDINGS_FIRST: TableOrder = { column: "ended", descending: true };

/**
 * A current grant as a phone lists it: its level and time under its name, and its status at the end.
 *
 * Active access also shows the share of its time that passed.
 */
const CURRENT_PHONE_ROW: TablePhoneRow<AccessGrantView> = {
  line: (grant) => (
    <>
      {grant.accessLevel?.name}, <GrantTimeWords grant={grant} inSentence />
    </>
  ),
  aside: (grant) => <GrantStateBadge grant={grant} />,
  below: (grant) => <GrantTimeBar grant={grant} />,
};

/** The props of the table of the member's grants. */
interface GrantTableProps {
  /** The list the table shows. */
  readonly listed: GrantListing;
  /** The grants. */
  readonly grants: readonly AccessGrantView[];
  /** The words typed into the search, marked in the names of the resources. */
  readonly find: string;
  /** The ID of the picked grant. */
  readonly picked: string;
  /** Picks a grant by its ID. */
  readonly onPick: (key: string) => void;
}

/**
 * Draws the table of the member's current grants, or of those that ended.
 *
 * The resource of each grant names its row. The current grants show their
 * status and their time, and start with the grants that changed last. The
 * grants that ended show how and when they ended, and start with those that
 * ended last. A phone lists the grants with their level and their time
 * under the name, the status at the end, and the share of the time that
 * passed below.
 */
export function GrantTable({
  listed,
  grants,
  find,
  picked,
  onPick,
}: GrantTableProps): ReactElement {
  const catalog = useCatalog();
  const now = useNow();
  return (
    <RecordsTable
      label={listed === "current" ? "Current access" : "Ended access"}
      rows={grants}
      keyOf={(grant) => grant.id?.uuid ?? ""}
      columns={
        listed === "current"
          ? currentColumnsOf(catalog, find, now)
          : endedColumnsOf(catalog, find, now)
      }
      phone={listed === "current" ? CURRENT_PHONE_ROW : endedPhoneRowOf(now)}
      defaultOrder={listed === "current" ? LATEST_CHANGES_FIRST : LATEST_ENDINGS_FIRST}
      picked={picked}
      onPick={onPick}
    />
  );
}

/** Builds the column that names the grants by their resources, the words found by the search marked. */
function resourceColumn(
  catalog: CatalogValue,
  find: string,
  width: string,
): TableColumn<AccessGrantView> {
  return {
    id: "resource",
    header: "Resource",
    width,
    cell: (grant) => <MarkedText text={RecordNames.resourceName(catalog, grant)} words={find} />,
    sortBy: (grant) => RecordNames.resourceName(catalog, grant),
  };
}

/** Builds the column of the access level of the grants. */
function levelColumn(width: string): TableColumn<AccessGrantView> {
  return {
    id: "level",
    header: "Access level",
    width,
    cell: (grant) => grant.accessLevel?.name,
    sortBy: (grant) => grant.accessLevel?.name ?? "",
  };
}

/** Builds the column of the period of the grants. */
function periodColumn(now: Date, width: string): TableColumn<AccessGrantView> {
  return {
    id: "period",
    header: "Period",
    width,
    cell: (grant) => Grants.periodOf(grant, now),
    sortBy: (grant) => Timestamps.secondsOf(grant.start),
  };
}

/** Lists the columns of the grants that give access now or later. */
function currentColumnsOf(
  catalog: CatalogValue,
  find: string,
  now: Date,
): readonly TableColumn<AccessGrantView>[] {
  return [
    resourceColumn(catalog, find, "24%"),
    levelColumn("12%"),
    periodColumn(now, "22%"),
    {
      id: "status",
      header: "Status",
      width: "12%",
      cell: (grant) => <GrantStateBadge grant={grant} />,
      sortBy: (grant) => (Grants.stateOf(grant, now) === "later" ? 1 : 0),
    },
    {
      id: "time",
      header: "Time",
      width: "16%",
      cell: (grant) => <GrantTiming grant={grant} />,
      sortBy: (grant) =>
        Grants.stateOf(grant, now) === "later"
          ? SCHEDULED_AFTER + Timestamps.secondsOf(grant.start)
          : Timestamps.secondsOf(grant.end),
    },
    {
      id: "updated",
      header: "Updated",
      width: "14%",
      cell: (grant) => Timestamps.format(Grants.updated(grant), now),
      sortBy: (grant) => Timestamps.secondsOf(Grants.updated(grant)),
    },
  ];
}

/** Lists the columns of the grants that ended or were revoked. */
function endedColumnsOf(
  catalog: CatalogValue,
  find: string,
  now: Date,
): readonly TableColumn<AccessGrantView>[] {
  return [
    resourceColumn(catalog, find, "26%"),
    levelColumn("14%"),
    periodColumn(now, "28%"),
    {
      id: "status",
      header: "Status",
      width: "16%",
      cell: (grant) => <GrantStateBadge grant={grant} />,
      sortBy: (grant) => (grant.revoked ? 1 : 0),
    },
    {
      id: "ended",
      header: "Ended",
      width: "16%",
      cell: (grant) => Timestamps.format(Grants.endedAt(grant), now),
      sortBy: (grant) => Timestamps.secondsOf(Grants.endedAt(grant)),
    },
  ];
}

/** Builds what a phone shows of a grant that ended: its level and period under its name, and its status at the end. */
function endedPhoneRowOf(now: Date): TablePhoneRow<AccessGrantView> {
  return {
    line: (grant) => (
      <>
        {grant.accessLevel?.name}, {Grants.periodOf(grant, now)}
      </>
    ),
    aside: (grant) => <GrantStateBadge grant={grant} />,
  };
}
