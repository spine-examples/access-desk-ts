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
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { Grants } from "../../domain/grants.js";
import { Requests } from "../../domain/requests.js";
import {
  useCatalog,
  useMyGrants,
  useMyRequests,
  useNow,
  type MyGrantsValue,
  type MyRequestsValue,
} from "../../features/member/member-context.js";
import { UnreadList } from "../../features/member/unread-list.js";
import { ChoiceFilter, FilterBar, SearchFilter } from "../../ui/filters/filter-bar.js";
import { MarkedText } from "../../ui/filters/marked-text.js";
import { TextSearch } from "../../ui/filters/text-search.js";
import { DocumentTitle } from "../../ui/page/document-title.js";
import { PageHeader } from "../../ui/page/page-header.js";
import { PageSurface } from "../../ui/page/page-surface.js";
import { useSearchParam } from "../../ui/page/use-search-param.js";
import { useSheetPresence } from "../../ui/sheet/use-sheet-presence.js";
import { StatusLine } from "../../ui/status/status-line.js";
import { StatusSign } from "../../ui/status/status-badge.js";
import { RecordsTable } from "../../ui/table/records-table.js";
import type { TableColumn, TableOrder, TablePhoneRow } from "../../ui/table/table-column.js";
import { ResourceAccessBadges } from "./resource-access-badges.js";
import { ResourceSheet } from "./resource-sheet/resource-sheet.js";

/** The order the catalog starts in: by the names of the resources. */
const BY_NAME: TableOrder = { column: "resource", descending: false };

/** A resource as a phone lists it: its category under its name, and the member's access to it below. */
const PHONE_ROW: TablePhoneRow<ResourceCatalogItem> = {
  line: (item) => item.category,
  below: (item) => <ResourceAccessBadges item={item} />,
};

/**
 * Lists the resources of the organization, and shows the one the member picks in the panel beside the list.
 *
 * The list starts sorted by name, and its headings sort it by name,
 * category, or the member's standing with a resource: active access first,
 * then an open request, then scheduled access, then none. The name and the
 * description of a resource are searched together, and the words found are
 * marked in them. The filters and the picked resource stay in the address,
 * so the browser's back button and a shared link return to them. A category
 * no resource has filters nothing.
 */
export function CatalogPage(): ReactElement {
  const catalog = useCatalog();
  const [find, setFind] = useSearchParam("find");
  const [category, setCategory] = useSearchParam("category");
  const [picked, setPicked] = useSearchParam("resource");
  const items = catalog.items ?? [];
  const categories = [...new Set(items.map((item) => item.category))].sort();
  const kept = categories.includes(category) ? category : "";
  const shown = items.filter(
    (item) =>
      (TextSearch.holds(item.name, find) || TextSearch.holds(item.description, find)) &&
      (kept === "" || item.category === kept),
  );
  const panel = useSheetPresence(catalog.byId.get(picked));
  return (
    <>
      <PageSurface>
        <DocumentTitle page="Catalog" />
        <PageHeader title="Catalog" />
        <FilterBar shown={shown.length} total={catalog.items?.length} thing="resource">
          <SearchFilter
            label="Filter by name or description"
            value={find}
            onChange={(value) => {
              setFind(value, { replace: true });
            }}
          />
          <ChoiceFilter
            label="Category"
            every="All categories"
            value={kept}
            options={categories}
            onChange={setCategory}
          />
        </FilterBar>
        <CatalogContent shown={shown} find={find} picked={picked} onPick={setPicked} />
      </PageSurface>
      {panel.shown === undefined ? null : (
        <ResourceSheet
          key={panel.shown.id?.uuid ?? ""}
          item={panel.shown}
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

/** The props of the list of the resources. */
interface CatalogContentProps {
  /** The resources that pass the filters. */
  readonly shown: readonly ResourceCatalogItem[];
  /** The words typed into the search. */
  readonly find: string;
  /** The ID of the picked resource. */
  readonly picked: string;
  /** Picks a resource by its ID. */
  readonly onPick: (key: string) => void;
}

/** Shows the resources that pass the filters, or why there are none to show. */
function CatalogContent({ shown, find, picked, onPick }: CatalogContentProps): ReactElement {
  const catalog = useCatalog();
  const grants = useMyGrants();
  const requests = useMyRequests();
  const now = useNow();
  if (catalog.items === undefined) {
    return <UnreadList list="catalog" failed={catalog.failed} />;
  }
  if (catalog.items.length === 0) {
    return <StatusLine>Your organization has no resources yet.</StatusLine>;
  }
  if (shown.length === 0) {
    return <StatusLine>No resource matches the filters.</StatusLine>;
  }
  return (
    <RecordsTable
      label="Resources"
      rows={shown}
      keyOf={(item) => item.id?.uuid ?? ""}
      columns={columnsOf(find, (item) => standingOf(item, grants, requests, now))}
      phone={PHONE_ROW}
      defaultOrder={BY_NAME}
      picked={picked}
      onPick={onPick}
    />
  );
}

/** Lists the columns of the catalog, the name of the resource first. */
function columnsOf(
  find: string,
  standing: (item: ResourceCatalogItem) => number,
): readonly TableColumn<ResourceCatalogItem>[] {
  return [
    {
      id: "resource",
      header: "Resource",
      width: "54%",
      cell: (item) => <MarkedText text={item.name} words={find} />,
      sortBy: (item) => item.name,
      mark: (item) =>
        item.policy?.openForRequests === true ? undefined : (
          <StatusSign
            mark="lock"
            label="Closed for requests"
            hint="Closed for requests. Its managers open it when it is ready."
          />
        ),
      subtitle: (item) => <MarkedText text={item.description} words={find} />,
    },
    {
      id: "category",
      header: "Category",
      width: "18%",
      cell: (item) => item.category,
      sortBy: (item) => item.category,
    },
    {
      id: "access",
      header: "Your access",
      width: "28%",
      cell: (item) => <ResourceAccessBadges item={item} />,
      sortBy: standing,
    },
  ];
}

/**
 * Ranks the member's standing with a resource, so the catalog sorts by it.
 *
 * Active access comes first, then an open request, then scheduled access,
 * then none.
 */
function standingOf(
  item: ResourceCatalogItem,
  grants: MyGrantsValue,
  requests: MyRequestsValue,
  now: Date,
): number {
  const resource = item.id?.uuid ?? "";
  const states = (grants.byResource.get(resource) ?? []).map((grant) => Grants.stateOf(grant, now));
  if (states.includes("active")) {
    return 0;
  }
  if (
    (requests.byResource.get(resource) ?? []).some((request) => Requests.isOpen(request.status))
  ) {
    return 1;
  }
  return states.includes("later") ? 2 : 3;
}
