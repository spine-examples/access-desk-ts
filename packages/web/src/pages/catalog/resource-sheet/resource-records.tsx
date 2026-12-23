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
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { Grants } from "../../../domain/grants.js";
import { Requests } from "../../../domain/requests.js";
import { Moments, Timestamps } from "../../../domain/time.js";
import { GrantStateBadge } from "../../../features/grants/grant-state-badge.js";
import {
  useMyGrants,
  useMyRequests,
  useNow,
  usePeople,
} from "../../../features/member/member-context.js";
import { Paths } from "../../../features/member/paths.js";
import { RecordNames } from "../../../features/member/record-names.js";
import { RequestStatusBadge } from "../../../features/requests/request-status-badge.js";
import { FoldedList } from "../../../ui/list/folded-list.js";
import { ListItem } from "../../../ui/list/list.js";
import { SheetSection } from "../../../ui/sheet/sheet-section.js";

/** The number of open requests and of history lines the panel shows before the rest unfolds. */
const SHOWN = 3;

/** The props of the member's records at a resource. */
interface ResourceRecordsProps {
  /** The resource. */
  readonly item: ResourceCatalogItem;
}

/**
 * Shows the member's access to a resource, their open requests for it, and the latest of what ended there.
 *
 * Each line names its access level and leads to its page. Active access
 * comes before scheduled access, the earliest start first, and shows the
 * first of each level. The requests show the first three, and the history
 * the three latest ended or revoked access and finished requests, the
 * newest first. Each part unfolds the rest in place when the member asks. A
 * part with nothing in it is left out.
 */
export function ResourceRecords({ item }: ResourceRecordsProps): ReactElement {
  const grants = useMyGrants();
  const requests = useMyRequests();
  const now = useNow();
  const resource = item.id?.uuid ?? "";
  const ofResource = grants.byResource.get(resource) ?? [];
  const asked = requests.byResource.get(resource) ?? [];
  const held = heldOf(ofResource, now);
  const firsts = held.filter(
    (grant, index) =>
      held.findIndex((other) => other.accessLevel?.name === grant.accessLevel?.name) === index,
  );
  const others = held.filter((grant) => !firsts.includes(grant));
  return (
    <>
      <RecordsSection
        title="Your access"
        shown={firsts.length}
        items={[...firsts, ...others].map((grant) => (
          <GrantItem key={grant.id?.uuid ?? ""} grant={grant} />
        ))}
      />
      <RecordsSection
        title="Your requests"
        shown={SHOWN}
        items={asked
          .filter((request) => Requests.isOpen(request.status))
          .map((request) => (
            <OpenRequestItem key={request.id?.uuid ?? ""} request={request} />
          ))}
      />
      <RecordsSection title="History" shown={SHOWN} items={historyOf(ofResource, asked, now)} />
    </>
  );
}

/** The props of one kind of the member's records at a resource. */
interface RecordsSectionProps {
  /** The name of the records. */
  readonly title: string;
  /** The number of the records shown before the rest unfolds. */
  readonly shown: number;
  /** The records, each as a line of the list. */
  readonly items: readonly ReactElement[];
}

/** Draws one kind of records under its name, or nothing while there are none. */
function RecordsSection({ title, shown, items }: RecordsSectionProps): ReactElement | null {
  return items.length === 0 ? null : (
    <SheetSection title={title}>
      <FoldedList first={items.slice(0, shown)} rest={items.slice(shown)} />
    </SheetSection>
  );
}

/** Lists the member's active and scheduled access to a resource: active access first, then by start. */
function heldOf(grants: readonly AccessGrantView[], now: Date): readonly AccessGrantView[] {
  return grants
    .filter((grant) => !Grants.hasEnded(grant, now))
    .toSorted(
      (left, right) =>
        Number(Grants.stateOf(left, now) === "later") -
          Number(Grants.stateOf(right, now) === "later") ||
        Timestamps.secondsOf(left.start) - Timestamps.secondsOf(right.start),
    );
}

/** Draws the member's access to a resource that ended or was revoked and their finished requests for it, the newest first. */
function historyOf(
  grants: readonly AccessGrantView[],
  requests: readonly AccessRequestView[],
  now: Date,
): readonly ReactElement[] {
  return [
    ...grants
      .filter((grant) => Grants.hasEnded(grant, now))
      .map((grant) => ({
        at: Timestamps.secondsOf(Grants.endedAt(grant)),
        item: <GrantItem key={`grant ${grant.id?.uuid ?? ""}`} grant={grant} />,
      })),
    ...requests
      .filter((request) => !Requests.isOpen(request.status))
      .map((request) => ({
        at: Timestamps.secondsOf(Requests.updated(request)),
        item: <FinishedRequestItem key={`request ${request.id?.uuid ?? ""}`} request={request} />,
      })),
  ]
    .sort((left, right) => right.at - left.at)
    .map(({ item }) => item);
}

/** The props of a line about a grant. */
interface GrantItemProps {
  /** The grant. */
  readonly grant: AccessGrantView;
}

/** Draws access of the member's: its level, its period, and where it stands. */
function GrantItem({ grant }: GrantItemProps): ReactElement {
  const now = useNow();
  return (
    <ListItem
      title={grant.accessLevel?.name ?? "Access"}
      detail={Grants.periodOf(grant, now)}
      aside={<GrantStateBadge grant={grant} />}
      to={Paths.grant(grant, now)}
    />
  );
}

/** The props of a line about a request. */
interface RequestItemProps {
  /** The request. */
  readonly request: AccessRequestView;
}

/** Draws an open request of the member's: the level it asks for, the time or the end it asks for, and its status. */
function OpenRequestItem({ request }: RequestItemProps): ReactElement {
  const grants = useMyGrants();
  const now = useNow();
  const end = Requests.proposedEnd(request);
  return (
    <ListItem
      title={RecordNames.levelOf(request, grants) ?? "Access"}
      detail={
        end === undefined
          ? Requests.timeOf(request, now)
          : `Extension until ${Moments.inSentence(end, now)}`
      }
      aside={<RequestStatusBadge request={request} hint={Requests.meaning(request.status)} />}
      to={Paths.request(request)}
    />
  );
}

/** Draws a finished request: the level it asked for, who decided it, the day it finished, and its status. */
function FinishedRequestItem({ request }: RequestItemProps): ReactElement {
  const grants = useMyGrants();
  const people = usePeople();
  const now = useNow();
  const finished = Timestamps.toDate(Requests.updated(request));
  return (
    <ListItem
      title={RecordNames.levelOf(request, grants) ?? "Access"}
      detail={[
        Requests.isExtension(request) ? "Extension" : undefined,
        Requests.decidedBy(request, people),
        finished === undefined ? undefined : Moments.day(finished, now),
      ]
        .filter((part) => part !== undefined)
        .join(", ")}
      aside={<RequestStatusBadge request={request} />}
      to={Paths.request(request)}
    />
  );
}
