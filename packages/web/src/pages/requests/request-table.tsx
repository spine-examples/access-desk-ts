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
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { Requests } from "../../domain/requests.js";
import { Timestamps } from "../../domain/time.js";
import {
  useCatalog,
  useMyGrants,
  useNow,
  usePeople,
  type CatalogValue,
  type MyGrantsValue,
  type People,
} from "../../features/member/member-context.js";
import { RecordNames } from "../../features/member/record-names.js";
import { RequestStatusBadge } from "../../features/requests/request-status-badge.js";
import { MarkedText } from "../../ui/filters/marked-text.js";
import { RecordsTable } from "../../ui/table/records-table.js";
import type { TableColumn, TableOrder, TablePhoneRow } from "../../ui/table/table-column.js";

/** The lists of requests: those still open, and the history of those that ended. */
export type RequestListing = "open" | "history";

/** The order both lists start in: the requests that changed last first, by the column of the time. */
const LATEST_CHANGES_FIRST: TableOrder = { column: "updated", descending: true };

/** A request as a phone lists it: the level and the time it asks for under its name, and its status at the end. */
const PHONE_ROW: TablePhoneRow<AccessRequestView> = {
  line: (request) => <RequestPhoneLine request={request} />,
  aside: (request) => <RequestStatusBadge request={request} />,
};

/** The props of the table of the member's requests. */
interface RequestTableProps {
  /** The list the table shows. */
  readonly listed: RequestListing;
  /** The requests. */
  readonly requests: readonly AccessRequestView[];
  /** The words typed into the search, marked in the names of the resources. */
  readonly find: string;
  /** The ID of the picked request. */
  readonly picked: string;
  /** Picks a request by its ID. */
  readonly onPick: (key: string) => void;
}

/**
 * Draws the table of the member's open requests, or of those that ended.
 *
 * The resource of each request names its row, and an extension request says
 * so under the name. The history also names who decided each request. Both
 * start with the requests that changed last.
 */
export function RequestTable({
  listed,
  requests,
  find,
  picked,
  onPick,
}: RequestTableProps): ReactElement {
  const catalog = useCatalog();
  const grants = useMyGrants();
  const people = usePeople();
  const now = useNow();
  return (
    <RecordsTable
      label={listed === "open" ? "Open requests" : "Finished requests"}
      rows={requests}
      keyOf={(request) => request.id?.uuid ?? ""}
      columns={columnsOf(listed, { catalog, grants, people, now, find })}
      phone={PHONE_ROW}
      defaultOrder={LATEST_CHANGES_FIRST}
      picked={picked}
      onPick={onPick}
    />
  );
}

/** The records and the search the columns of the requests read. */
interface ColumnSources {
  /** The resources of the organization. */
  readonly catalog: CatalogValue;
  /** The member's grants. */
  readonly grants: MyGrantsValue;
  /** The email addresses of the members of the organization. */
  readonly people: People;
  /** The current moment. */
  readonly now: Date;
  /** The words typed into the search. */
  readonly find: string;
}

/** Lists the columns of a list of requests, the resource first. */
function columnsOf(
  listed: RequestListing,
  { catalog, grants, people, now, find }: ColumnSources,
): readonly TableColumn<AccessRequestView>[] {
  const open = listed === "open";
  const decider: readonly TableColumn<AccessRequestView>[] = open
    ? []
    : [
        {
          id: "decidedBy",
          header: "Decided by",
          width: "21%",
          cell: (request) => <DeciderName name={Requests.decidedBy(request, people) ?? ""} />,
          sortBy: (request) => Requests.decidedBy(request, people) ?? "",
        },
      ];
  return [
    {
      id: "resource",
      header: "Resource",
      width: open ? "26%" : "20%",
      cell: (request) => (
        <MarkedText text={RecordNames.resourceName(catalog, request)} words={find} />
      ),
      sortBy: (request) => RecordNames.resourceName(catalog, request),
      subtitle: (request) => (Requests.isExtension(request) ? "Extension" : undefined),
    },
    {
      id: "level",
      header: "Access level",
      width: open ? "14%" : "11%",
      cell: (request) => RecordNames.levelOf(request, grants) ?? "",
      sortBy: (request) => RecordNames.levelOf(request, grants) ?? "",
    },
    {
      id: "period",
      header: "Period",
      width: open ? "24%" : "20%",
      cell: (request) => Requests.timeOf(request, now),
      sortBy: (request) => lengthOf(request, grants),
    },
    {
      id: "status",
      header: "Status",
      width: open ? "20%" : "14%",
      cell: (request) => <RequestStatusBadge request={request} />,
      sortBy: (request) => request.status,
    },
    ...decider,
    {
      id: "updated",
      header: "Updated",
      width: open ? "16%" : "14%",
      cell: (request) => Timestamps.format(Requests.updated(request), now),
      sortBy: (request) => Timestamps.secondsOf(Requests.updated(request)),
    },
  ];
}

/** The props of the name of the manager who decided a request. */
interface DeciderNameProps {
  /** The email address of the manager, or the words in its place. */
  readonly name: string;
}

/** Draws the name of the manager who decided a request, with an email address free to wrap after its `@`. */
function DeciderName({ name }: DeciderNameProps): ReactElement {
  const domain = name.indexOf("@") + 1;
  return (
    <>
      {name.slice(0, domain)}
      <wbr />
      {name.slice(domain)}
    </>
  );
}

/** The props of a request as a phone lists it. */
interface RequestPhoneLineProps {
  /** The request. */
  readonly request: AccessRequestView;
}

/**
 * Draws the level and the time a request asks for, as a phone shows them under its name.
 *
 * The level of an extension is unknown until the grants are read, so the line
 * holds the time alone until then.
 */
function RequestPhoneLine({ request }: RequestPhoneLineProps): ReactElement {
  const grants = useMyGrants();
  const now = useNow();
  const level = RecordNames.levelOf(request, grants);
  const time = Requests.timeOf(request, now);
  return (
    <>{level === undefined ? time : `${level}, ${time.charAt(0).toLowerCase()}${time.slice(1)}`}</>
  );
}

/**
 * Counts the seconds the access a request asks for lasts, so requests sort by how long they ask for.
 *
 * Time from the approval counts its length, set time the time between its
 * start and end, and an extension the whole access it asks for, from the
 * start of the grant to the new end.
 */
function lengthOf(request: AccessRequestView, grants: MyGrantsValue): number {
  const kind = request.snapshot?.kind;
  if (kind?.case === "extension") {
    const grant = grants.byId.get(Requests.extendedGrant(request) ?? "");
    return grant?.start === undefined || kind.value.proposedEnd === undefined
      ? 0
      : Number(kind.value.proposedEnd.seconds - grant.start.seconds);
  }
  const period = kind?.case === "newRequest" ? kind.value.period?.kind : undefined;
  if (period?.case === "immediateDuration") {
    return Number(period.value.seconds);
  }
  return period?.case === "scheduled" &&
    period.value.start !== undefined &&
    period.value.end !== undefined
    ? Number(period.value.end.seconds - period.value.start.seconds)
    : 0;
}
