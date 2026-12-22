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
import { Requests } from "../../domain/requests.js";
import { useCatalog, useMyRequests } from "../../features/member/member-context.js";
import { RecordNames } from "../../features/member/record-names.js";
import { UnreadList } from "../../features/member/unread-list.js";
import { ButtonLink } from "../../ui/button/button.js";
import { FilterBar, SearchFilter } from "../../ui/filters/filter-bar.js";
import { FoundElsewhere } from "../../ui/filters/found-elsewhere.js";
import { TextSearch } from "../../ui/filters/text-search.js";
import { PageHeader } from "../../ui/page/page-header.js";
import { PageSurface } from "../../ui/page/page-surface.js";
import { useSearchParam } from "../../ui/page/use-search-param.js";
import { useSheetPresence } from "../../ui/sheet/use-sheet-presence.js";
import { StatusLine } from "../../ui/status/status-line.js";
import { RequestSheet } from "./request-sheet.js";
import { RequestTable, type RequestListing } from "./request-table.js";

/** The props of a list of the member's requests. */
interface RequestListProps {
  /** The list: the requests still open, or the history of those that ended. */
  readonly listed: RequestListing;
}

/**
 * Lists the member's open requests or the history of those that ended, and shows the one picked.
 *
 * Both lists start with the requests that changed last, and the headings
 * sort them in other orders. The names of the resources are searched, and
 * the words found are marked in them. A search that finds nothing here, but
 * finds requests in the other list, links to them. The member picks a
 * request to see where it stands, and cancels one that is still pending. The
 * search and the picked request stay in the address.
 */
export function RequestList({ listed }: RequestListProps): ReactElement {
  const requests = useMyRequests();
  const catalog = useCatalog();
  const [find, setFind] = useSearchParam("find");
  const [picked, setPicked] = useSearchParam("request");
  const items = requests.items ?? [];
  const isHere = (request: AccessRequestView) =>
    Requests.isOpen(request.status) === (listed === "open");
  const here = items.filter(isHere);
  const matches = (request: AccessRequestView) =>
    TextSearch.holds(RecordNames.resourceName(catalog, request), find);
  const shown = here.filter(matches);
  const elsewhere =
    find.trim() === "" ? 0 : items.filter((request) => !isHere(request) && matches(request)).length;
  const panel = useSheetPresence(requests.byId.get(picked));
  return (
    <>
      <PageSurface>
        {listed === "open" ? (
          <PageHeader
            title="My requests"
            action={
              <ButtonLink look="text" icon="clock" to="/requests/history">
                History
              </ButtonLink>
            }
          />
        ) : (
          <PageHeader
            title="Request history"
            trail={[{ to: "/requests", label: "My requests" }, { label: "Request history" }]}
          />
        )}
        <FilterBar
          shown={shown.length}
          total={requests.items === undefined ? undefined : here.length}
          thing="request"
        >
          <SearchFilter
            label="Filter by resource"
            value={find}
            onChange={(value) => {
              setFind(value, { replace: true });
            }}
          />
        </FilterBar>
        <RequestListContent
          listed={listed}
          total={here.length}
          shown={shown}
          find={find}
          elsewhere={elsewhere}
          picked={picked}
          onPick={setPicked}
        />
      </PageSurface>
      {panel.shown === undefined ? null : (
        <RequestSheet
          key={panel.shown.id?.uuid ?? ""}
          request={panel.shown}
          enters={panel.enters}
          leaving={panel.leaving}
          onClose={() => {
            setPicked("");
          }}
        />
      )}
    </>
  );
}

/** The props of the content of a list of requests. */
interface RequestListContentProps {
  /** The list. */
  readonly listed: RequestListing;
  /** The number of requests in the list, the search aside. */
  readonly total: number;
  /** The requests the search finds. */
  readonly shown: readonly AccessRequestView[];
  /** The words typed into the search. */
  readonly find: string;
  /** The number of requests in the other list that the search finds. */
  readonly elsewhere: number;
  /** The ID of the picked request. */
  readonly picked: string;
  /** Picks a request by its ID. */
  readonly onPick: (key: string) => void;
}

/** Shows the requests the search finds, why none shows, or that the requests are still read. */
function RequestListContent({
  listed,
  total,
  shown,
  find,
  elsewhere,
  picked,
  onPick,
}: RequestListContentProps): ReactElement {
  const requests = useMyRequests();
  if (requests.items === undefined) {
    return <UnreadList list="requests" failed={requests.failed} />;
  }
  if (total === 0) {
    return (
      <StatusLine>
        {listed === "open" ? (
          <>
            No request is open. Find a resource in the <Link to="/catalog">Catalog</Link> to request
            access.
          </>
        ) : (
          "No request has finished yet."
        )}
      </StatusLine>
    );
  }
  if (shown.length === 0) {
    return <NoRequestMatches listed={listed} find={find} elsewhere={elsewhere} />;
  }
  return (
    <RequestTable listed={listed} requests={shown} find={find} picked={picked} onPick={onPick} />
  );
}

/** The props of the line in place of a list of requests that the search empties. */
interface NoRequestMatchesProps {
  /** The list. */
  readonly listed: RequestListing;
  /** The words typed into the search. */
  readonly find: string;
  /** The number of requests in the other list that the search finds. */
  readonly elsewhere: number;
}

/** Says that no request of the list matches the search, and links to the requests of the other list it finds. */
function NoRequestMatches({ listed, find, elsewhere }: NoRequestMatchesProps): ReactElement {
  return (
    <StatusLine>
      {listed === "open"
        ? "No open request matches the filter."
        : "No finished request matches the filter."}
      <FoundElsewhere
        count={elsewhere}
        thing={listed === "open" ? "finished request" : "open request"}
        page={listed === "open" ? "/requests/history" : "/requests"}
        find={find}
      />
    </StatusLine>
  );
}
