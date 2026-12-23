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
import { OrganizationViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/organization_pb.js";
import type { Membership, Person } from "../../api/authentication.js";
import { MemberViews } from "../../api/views/member-views.js";
import { useLiveLists } from "../../api/views/use-live-lists.js";
import { Moments } from "../../domain/time.js";
import {
  CatalogContext,
  LiveUpdatesContext,
  MemberContext,
  MyGrantsContext,
  MyRequestsContext,
  NowContext,
  PeopleContext,
  type People,
} from "./member-context.js";
import { MemberLookups } from "./member-lookups.js";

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
  const updates = useMemo(() => ({ stale, reconnect }), [stale, reconnect]);
  const catalog = useMemo(
    () => ({ ...lists.catalog, ...MemberLookups.ofCatalog(lists.catalog.items) }),
    [lists.catalog],
  );
  const requests = useMemo(
    () => ({ ...lists.requests, ...MemberLookups.ofRequests(lists.requests.items) }),
    [lists.requests],
  );
  const grants = useMemo(
    () => ({ ...lists.grants, ...MemberLookups.ofGrants(lists.grants.items) }),
    [lists.grants],
  );
  const people = usePeopleOf(organization.id);
  const tick = useTick();
  const now = useMemo(
    () => Moments.latest(tick, requests.arrivedAt, grants.arrivedAt),
    [tick, requests.arrivedAt, grants.arrivedAt],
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

/** Reads the email addresses of the members of an organization, none until they are read. */
function usePeopleOf(organization: string): People {
  const read = useEntityQuery(
    () => MemberViews.organization(create(OrganizationIdSchema, { value: organization })),
    [organization],
  );
  return useMemo(() => {
    const state = read.status === "success" ? read.value.message[0]?.state : undefined;
    const view =
      state === undefined ? undefined : AnyPacker.tryUnpack(state, OrganizationViewSchema);
    return new Map(
      view?.member.map(({ person, emailAddress }) => [
        person?.uuid ?? "",
        emailAddress?.value ?? "",
      ]),
    );
  }, [read]);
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
