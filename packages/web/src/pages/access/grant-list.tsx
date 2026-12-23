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
import { useCatalog, useMyGrants, useNow } from "../../features/member/member-context.js";
import { RecordNames } from "../../features/member/record-names.js";
import { UnreadList } from "../../features/member/unread-list.js";
import { ButtonLink } from "../../ui/button/button.js";
import { ChoiceFilter, FilterBar, SearchFilter } from "../../ui/filters/filter-bar.js";
import { FoundElsewhere } from "../../ui/filters/found-elsewhere.js";
import { TextSearch } from "../../ui/filters/text-search.js";
import { PageHeader } from "../../ui/page/page-header.js";
import { PageSurface } from "../../ui/page/page-surface.js";
import { useSearchParam } from "../../ui/page/use-search-param.js";
import { useSheetPresence } from "../../ui/sheet/use-sheet-presence.js";
import { StatusLine } from "../../ui/status/status-line.js";
import { GrantSheet } from "./grant-sheet/grant-sheet.js";
import { GrantTable, type GrantListing } from "./grant-table.js";

/** The statuses of the grants in the current list, as the member picks them. */
const CURRENT_STATUSES = ["Active", "Scheduled"] as const;

/** The props of a list of the member's grants. */
interface GrantListProps {
  /** The list: the grants that give access now or later, or the history of those that ended. */
  readonly listed: GrantListing;
}

/**
 * Lists the member's current grants or the history of those that ended, and shows the one picked.
 *
 * The current list starts with the grants that changed last first, and the
 * history with those that ended last first. The headings sort them in other
 * orders. The names of the resources are searched, and the words found are
 * marked in them. The current list also keeps only the active or only the
 * scheduled grants, starting with the status the address names. A search
 * that finds nothing here, but finds grants in the other list, links to
 * them. The member picks a grant to see it, and requests the extension of an
 * active one. The filters and the picked grant stay in the address.
 */
export function GrantList({ listed }: GrantListProps): ReactElement {
  const grants = useMyGrants();
  const catalog = useCatalog();
  const now = useNow();
  const [find, setFind] = useSearchParam("find");
  const [status, setStatus] = useSearchParam("status");
  const [picked, setPicked] = useSearchParam("grant");
  const kept = listed === "current" ? statusIn(status) : "";
  const items = grants.items ?? [];
  const isHere = (grant: AccessGrantView) => Grants.hasEnded(grant, now) === (listed === "history");
  const here = items.filter(isHere);
  const matches = (grant: AccessGrantView) =>
    TextSearch.holds(RecordNames.resourceName(catalog, grant), find);
  const shown = here.filter(
    (grant) => matches(grant) && (kept === "" || statusOf(grant, now) === kept),
  );
  const elsewhere =
    find.trim() === "" ? 0 : items.filter((grant) => !isHere(grant) && matches(grant)).length;
  const panel = useSheetPresence(grants.byId.get(picked));
  return (
    <>
      <PageSurface>
        {listed === "current" ? (
          <PageHeader
            title="My access"
            action={
              <ButtonLink look="text" icon="clock" to="/access/history">
                History
              </ButtonLink>
            }
          />
        ) : (
          <PageHeader
            title="Access history"
            trail={[{ to: "/access", label: "My access" }, { label: "Access history" }]}
          />
        )}
        <FilterBar
          shown={shown.length}
          total={grants.items === undefined ? undefined : here.length}
          thing="grant"
        >
          <SearchFilter
            label="Filter by resource"
            value={find}
            onChange={(value) => {
              setFind(value, { replace: true });
            }}
          />
          {listed === "current" ? (
            <ChoiceFilter
              label="Filter by status"
              every="Any status"
              value={kept}
              options={CURRENT_STATUSES}
              onChange={setStatus}
            />
          ) : null}
        </FilterBar>
        <GrantListContent
          listed={listed}
          total={here.length}
          shown={shown}
          find={find}
          status={kept}
          elsewhere={elsewhere}
          picked={picked}
          onPick={setPicked}
        />
      </PageSurface>
      {panel.shown === undefined ? null : (
        <GrantSheet
          key={panel.shown.id?.uuid ?? ""}
          grant={panel.shown}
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

/** The props of the content of a list of grants. */
interface GrantListContentProps {
  /** The list. */
  readonly listed: GrantListing;
  /** The number of grants in the list, the filters aside. */
  readonly total: number;
  /** The grants that pass the filters. */
  readonly shown: readonly AccessGrantView[];
  /** The words typed into the search. */
  readonly find: string;
  /** The status the list keeps, or an empty string for every status. */
  readonly status: string;
  /** The number of grants in the other list that the search finds. */
  readonly elsewhere: number;
  /** The ID of the picked grant. */
  readonly picked: string;
  /** Picks a grant by its ID. */
  readonly onPick: (key: string) => void;
}

/** Shows the grants that pass the filters, why none shows, or that the grants are still read. */
function GrantListContent({
  listed,
  total,
  shown,
  find,
  status,
  elsewhere,
  picked,
  onPick,
}: GrantListContentProps): ReactElement {
  const grants = useMyGrants();
  if (grants.items === undefined) {
    return <UnreadList list="grants" failed={grants.failed} />;
  }
  if (total === 0) {
    return (
      <StatusLine>
        {listed === "current" ? (
          <>
            You have no active or scheduled access. Find a resource in the{" "}
            <Link to="/catalog">Catalog</Link> to request it.
          </>
        ) : (
          "No access has ended yet."
        )}
      </StatusLine>
    );
  }
  if (shown.length === 0) {
    return <NoGrantMatches listed={listed} find={find} status={status} elsewhere={elsewhere} />;
  }
  return <GrantTable listed={listed} grants={shown} find={find} picked={picked} onPick={onPick} />;
}

/** The props of the line in place of a list of grants that the filters empty. */
interface NoGrantMatchesProps {
  /** The list. */
  readonly listed: GrantListing;
  /** The words typed into the search. */
  readonly find: string;
  /** The status the list keeps, or an empty string for every status. */
  readonly status: string;
  /** The number of grants in the other list that the search finds. */
  readonly elsewhere: number;
}

/** Says that no grant of the list passes the filters, and links to the grants of the other list the search finds. */
function NoGrantMatches({ listed, find, status, elsewhere }: NoGrantMatchesProps): ReactElement {
  return (
    <StatusLine>
      {noMatchOf(listed, find, status)}
      <FoundElsewhere
        count={elsewhere}
        thing={listed === "current" ? "ended grant" : "current grant"}
        page={listed === "current" ? "/access/history" : "/access"}
        find={find}
      />
    </StatusLine>
  );
}

/** Says that no grant of a list passes the filters, in the words of the filters. */
function noMatchOf(listed: GrantListing, find: string, status: string): string {
  if (listed === "history") {
    return "No ended access matches the filter.";
  }
  const sought = status === "" ? "active or scheduled" : status.toLocaleLowerCase();
  return find.trim() === ""
    ? `You have no ${sought} access.`
    : `No ${sought} access matches the filter.`;
}

/** Reads the status the current list keeps from the address, or every status when it names none of them. */
function statusIn(value: string): string {
  return CURRENT_STATUSES.find((status) => status === value) ?? "";
}

/** Names the status of a grant in the current list, as the member picks it. */
function statusOf(grant: AccessGrantView, now: Date): string {
  return Grants.stateOf(grant, now) === "later" ? "Scheduled" : "Active";
}
