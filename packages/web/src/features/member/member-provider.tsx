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

import { create } from "@bufbuild/protobuf";
import { useEntityQuery } from "@spine-event-engine/client-react";
import { AnyPacker } from "@spine-event-engine/core";
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import {
  OrganizationIdSchema,
  PersonIdSchema,
} from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { OrganizationViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import type { Membership, Person } from "../../api/authentication.js";
import { MemberViews } from "../../api/views/member-views.js";
import { useLiveLists } from "../../api/views/use-live-lists.js";
import { Requests } from "../../domain/access.js";
import { Moments } from "../../domain/time.js";
import {
  CatalogContext,
  LiveUpdatesContext,
  MemberContext,
  MyGrantsContext,
  MyRequestsContext,
  NowContext,
  PeopleContext,
} from "./member-context.js";

/** The time between the moments the pages count the time left from. */
const TICK_MS = 30_000;

/** The props of {@link MemberProvider}. */
interface MemberProviderProps {
  /** The signed-in person. */
  readonly person: Person;
  /** The organization the person works in. */
  readonly organization: Membership;
  /** The pages of the member. */
  readonly children: ReactNode;
}

/**
 * Reads the member's records once for all their pages, and keeps them up to date.
 *
 * One subscription brings the changes of all the records for the whole visit,
 * so moving between the pages starts none. Each record has a context of its
 * own, so a change to one shows again only the components that read it. The
 * lookups the pages need are built once for each change of the items.
 */
export function MemberProvider({
  person,
  organization,
  children,
}: MemberProviderProps): ReactElement {
  const personId = useMemo(() => create(PersonIdSchema, { uuid: person.id }), [person.id]);
  const member = useMemo(
    () => ({ person, personId, organization }),
    [person, personId, organization],
  );
  const views = useMemo(
    () => ({
      catalog: MemberViews.catalog(),
      requests: MemberViews.requestsOf(personId),
      grants: MemberViews.grantsOf(personId),
    }),
    [personId],
  );

  const { lists, stale, reconnect } = useLiveLists(views);
  const { catalog: catalogList, requests: requestList, grants: grantList } = lists;
  const updates = useMemo(() => ({ stale, reconnect }), [stale, reconnect]);

  const catalogIndex = useMemo(
    () => ({ byId: byKey(catalogList.items, (item) => item.id?.uuid) }),
    [catalogList.items],
  );
  const catalog = useMemo(() => ({ ...catalogList, ...catalogIndex }), [catalogList, catalogIndex]);

  const requestIndex = useMemo(() => requestIndexOf(requestList.items), [requestList.items]);
  const requests = useMemo(
    () => ({ ...requestList, ...requestIndex }),
    [requestList, requestIndex],
  );

  const grantIndex = useMemo(() => grantIndexOf(grantList.items), [grantList.items]);
  const grants = useMemo(() => ({ ...grantList, ...grantIndex }), [grantList, grantIndex]);

  const members = useEntityQuery(
    () => MemberViews.organization(create(OrganizationIdSchema, { value: organization.id })),
    [organization.id],
  );
  const people = useMemo(() => {
    const state = members.status === "success" ? members.value.message[0]?.state : undefined;
    const view =
      state === undefined ? undefined : AnyPacker.tryUnpack(state, OrganizationViewSchema);
    return new Map(
      (view?.member ?? []).map((entry) => [
        entry.person?.uuid ?? "",
        entry.emailAddress?.value ?? "",
      ]),
    );
  }, [members]);

  const tick = useTick();
  const now = useMemo(
    () => Moments.latest(tick, requestList.arrivedAt, grantList.arrivedAt),
    [tick, requestList.arrivedAt, grantList.arrivedAt],
  );

  return (
    <MemberContext value={member}>
      <CatalogContext value={catalog}>
        <MyRequestsContext value={requests}>
          <MyGrantsContext value={grants}>
            <LiveUpdatesContext value={updates}>
              <PeopleContext value={people}>
                <NowContext value={now}>{children}</NowContext>
              </PeopleContext>
            </LiveUpdatesContext>
          </MyGrantsContext>
        </MyRequestsContext>
      </CatalogContext>
    </MemberContext>
  );
}

/** Returns the current moment, moved on every half a minute. */
function useTick(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, TICK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return now;
}

/** Builds the lookups of the member's requests the pages need. */
function requestIndexOf(items: readonly AccessRequestView[] | undefined): {
  readonly byId: ReadonlyMap<string, AccessRequestView>;
  readonly byResource: ReadonlyMap<string, readonly AccessRequestView[]>;
  readonly extensionsByGrant: ReadonlyMap<string, readonly AccessRequestView[]>;
  readonly openExtensionByGrant: ReadonlyMap<string, AccessRequestView>;
} {
  const all = items ?? [];
  const extensions = all.filter((request) => request.snapshot?.kind.case === "extension");
  const grantOf = (request: AccessRequestView) => {
    const kind = request.snapshot?.kind;
    return kind?.case === "extension" ? kind.value.grant?.uuid : undefined;
  };
  return {
    byId: byKey(all, (request) => request.id?.uuid),
    byResource: groupBy(all, (request) => request.resource?.uuid),
    extensionsByGrant: groupBy(extensions, grantOf),
    openExtensionByGrant: byKey(
      extensions.filter((request) => Requests.isOpen(request.status)).toReversed(),
      grantOf,
    ),
  };
}

/** Builds the lookups of the member's grants the pages need. */
function grantIndexOf(items: readonly AccessGrantView[] | undefined): {
  readonly byId: ReadonlyMap<string, AccessGrantView>;
  readonly byResource: ReadonlyMap<string, readonly AccessGrantView[]>;
  readonly byRequest: ReadonlyMap<string, AccessGrantView>;
} {
  const all = items ?? [];
  const byRequest = new Map<string, AccessGrantView>();
  for (const grant of all) {
    for (const request of [grant.request, ...grant.extension]) {
      if (request !== undefined && !byRequest.has(request.uuid)) {
        byRequest.set(request.uuid, grant);
      }
    }
  }
  return {
    byId: byKey(all, (grant) => grant.id?.uuid),
    byResource: groupBy(all, (grant) => grant.resource?.uuid),
    byRequest,
  };
}

/**
 * Builds a lookup of items by a key of each, leaving out the items without one.
 *
 * A later item with the same key replaces an earlier one.
 */
function byKey<Item>(
  items: readonly Item[] | undefined,
  keyOf: (item: Item) => string | undefined,
): ReadonlyMap<string, Item> {
  const found = new Map<string, Item>();
  for (const item of items ?? []) {
    const key = keyOf(item);
    if (key !== undefined) {
      found.set(key, item);
    }
  }
  return found;
}

/** Groups items by a key of each, in their order, leaving out the items without one. */
function groupBy<Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string | undefined,
): ReadonlyMap<string, readonly Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = key === undefined ? undefined : groups.get(key);
    if (group !== undefined) {
      group.push(item);
    } else if (key !== undefined) {
      groups.set(key, [item]);
    }
  }
  return groups;
}
