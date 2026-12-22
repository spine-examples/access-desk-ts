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

import { createContext, use, type Context } from "react";
import type { PersonId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import type { Membership, Person } from "../../api/authentication.js";
import type { LiveListValue } from "../../api/views/live-list.js";
import type { ShownLists } from "../../api/views/use-live-lists.js";

/** The signed-in member, and the organization they work in. */
export interface MemberValue {
  /** The signed-in person. */
  readonly person: Person;
  /** The identifier of the signed-in person, as the read models hold it. */
  readonly personId: PersonId;
  /** The organization the person works in. */
  readonly organization: Membership;
}

/** The resources of the organization, kept up to date. */
export interface CatalogValue extends LiveListValue<ResourceCatalogItem> {
  /** The resources, by their identifiers. */
  readonly byId: ReadonlyMap<string, ResourceCatalogItem>;
}

/** The requests for access the member made, kept up to date. */
export interface MyRequestsValue extends LiveListValue<AccessRequestView> {
  /** The requests, by their identifiers. */
  readonly byId: ReadonlyMap<string, AccessRequestView>;
  /** The requests for each resource, by the identifier of the resource. */
  readonly byResource: ReadonlyMap<string, readonly AccessRequestView[]>;
  /** The extension requests for each grant, by the identifier of the grant. */
  readonly extensionsByGrant: ReadonlyMap<string, readonly AccessRequestView[]>;
  /**
   * The extension request for each grant that still waits for a check or a
   * decision, by the identifier of the grant.
   */
  readonly openExtensionByGrant: ReadonlyMap<string, AccessRequestView>;
}

/** The grants of access the member holds, kept up to date. */
export interface MyGrantsValue extends LiveListValue<AccessGrantView> {
  /** The grants, by their identifiers. */
  readonly byId: ReadonlyMap<string, AccessGrantView>;
  /** The grants for each resource, by the identifier of the resource. */
  readonly byResource: ReadonlyMap<string, readonly AccessGrantView[]>;
  /** The grant each request gave or extended, by the identifier of the request. */
  readonly byRequest: ReadonlyMap<string, AccessGrantView>;
}

/** Whether the lists of the member may be out of date, and the way to bring them up to date. */
export type LiveUpdatesValue = Pick<ShownLists<never>, "stale" | "reconnect">;

/** The email addresses of the members of the organization, by the identifiers of the people. */
export type People = ReadonlyMap<string, string>;

/** Shares the signed-in member with the pages of a member. */
export const MemberContext = createContext<MemberValue | undefined>(undefined);

/** Shares the resources of the organization with the pages of a member. */
export const CatalogContext = createContext<CatalogValue | undefined>(undefined);

/** Shares the member's requests for access with their pages. */
export const MyRequestsContext = createContext<MyRequestsValue | undefined>(undefined);

/** Shares the member's grants of access with their pages. */
export const MyGrantsContext = createContext<MyGrantsValue | undefined>(undefined);

/** Shares whether the lists of the member are up to date with the frame of their pages. */
export const LiveUpdatesContext = createContext<LiveUpdatesValue | undefined>(undefined);

/** Shares the email addresses of the members of the organization with the pages of a member. */
export const PeopleContext = createContext<People | undefined>(undefined);

/** Shares the moment the pages of a member count the time left from. */
export const NowContext = createContext<Date | undefined>(undefined);

/**
 * Returns the signed-in member and their organization.
 *
 * @throws Error if no `MemberProvider` is above the component.
 */
export function useMember(): MemberValue {
  return useProvided(MemberContext);
}

/**
 * Returns the resources of the organization.
 *
 * @throws Error if no `MemberProvider` is above the component.
 */
export function useCatalog(): CatalogValue {
  return useProvided(CatalogContext);
}

/**
 * Returns the requests for access the member made.
 *
 * @throws Error if no `MemberProvider` is above the component.
 */
export function useMyRequests(): MyRequestsValue {
  return useProvided(MyRequestsContext);
}

/**
 * Returns the grants of access the member holds.
 *
 * @throws Error if no `MemberProvider` is above the component.
 */
export function useMyGrants(): MyGrantsValue {
  return useProvided(MyGrantsContext);
}

/**
 * Returns whether the lists of the member are up to date, and the way to bring them up to date.
 *
 * @throws Error if no `MemberProvider` is above the component.
 */
export function useLiveUpdates(): LiveUpdatesValue {
  return useProvided(LiveUpdatesContext);
}

/**
 * Returns the email addresses of the members of the organization, by the identifiers of the people.
 *
 * @throws Error if no `MemberProvider` is above the component.
 */
export function usePeople(): People {
  return useProvided(PeopleContext);
}

/**
 * Returns the moment the pages count the time left from.
 *
 * The moment moves on every half a minute, and whenever new requests or
 * grants arrive, so a grant given a moment ago counts as active.
 *
 * @throws Error if no `MemberProvider` is above the component.
 */
export function useNow(): Date {
  return useProvided(NowContext);
}

/** Reads a context the member's provider fills in, and fails outside it. */
function useProvided<Value>(context: Context<Value | undefined>): Value {
  const value = use(context);
  if (value === undefined) {
    throw new Error("A page of a member shows outside `MemberProvider`.");
  }
  return value;
}
