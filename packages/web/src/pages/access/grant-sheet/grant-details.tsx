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

import { timestampDate, type Timestamp } from "@bufbuild/protobuf/wkt";
import type { ReactElement } from "react";
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { Grants } from "../../../domain/grants.js";
import { Requests } from "../../../domain/requests.js";
import { Resources } from "../../../domain/resources.js";
import { Durations, Timestamps } from "../../../domain/time.js";
import { GrantStateBadge } from "../../../features/grants/grant-state-badge.js";
import {
  useMyRequests,
  useNow,
  type MyRequestsValue,
} from "../../../features/member/member-context.js";
import { Paths } from "../../../features/member/paths.js";
import { RequestStatusBadge } from "../../../features/requests/request-status-badge.js";
import { BlockedSubmission } from "../../../features/submission/submission-notice.js";
import { DetailList } from "../../../ui/list/detail-list.js";
import { List, ListItem } from "../../../ui/list/list.js";
import { SheetSection } from "../../../ui/sheet/sheet-section.js";
import { Notice } from "../../../ui/status/notice.js";

/** The props of the details of a grant. */
interface GrantDetailsProps {
  /** The grant. */
  readonly grant: AccessGrantView;
  /** The resource of the grant, or nothing while the catalog does not list it. */
  readonly item: ResourceCatalogItem | undefined;
  /** The pending request that keeps the member from extending the grant, when there is one. */
  readonly blocking: AccessRequestView | undefined;
  /** The seconds the grant may still grow by, or nothing when its resource sets no limit. */
  readonly room: number | undefined;
}

/**
 * Shows where a grant stands, and the requests behind it.
 *
 * Active and scheduled access also shows the longest access the resource
 * allows, and active access why it may not be extended. The requests are the
 * one that gave the access, then its extensions, in the order the member
 * sent them. Each links to its details.
 */
export function GrantDetails({ grant, item, blocking, room }: GrantDetailsProps): ReactElement {
  const requests = useMyRequests();
  const now = useNow();
  const state = Grants.stateOf(grant, now);
  const behind = requestsBehind(grant, requests);
  return (
    <>
      <SheetSection title="Overview">
        <DetailList
          details={[
            { name: "Access level", value: grant.accessLevel?.name ?? "" },
            { name: "Status", value: <GrantStateBadge grant={grant} /> },
            { name: "Period", value: Grants.periodOf(grant, now) },
            {
              name: "Time left",
              value: state === "active" ? leftBefore(grant.end, now) : undefined,
            },
            {
              name: "Starts in",
              value: state === "later" ? leftBefore(grant.start, now) : undefined,
            },
            {
              name: "Maximum duration",
              value:
                item === undefined || Grants.hasEnded(grant, now)
                  ? undefined
                  : Resources.longest(item),
            },
            { name: "Granted", value: Timestamps.format(grant.whenGranted, now) },
            { name: "Revoked", value: Timestamps.format(grant.whenRevoked, now) },
          ]}
        />
      </SheetSection>
      {state === "active" && item !== undefined ? (
        <ExtensionObstacle item={item} room={room} blocking={blocking} />
      ) : null}
      {behind.length === 0 ? null : (
        <SheetSection title="Requests">
          <List>
            {behind.map((request) => (
              <ListItem
                key={request.id?.uuid ?? ""}
                title={Requests.isExtension(request) ? "Extension" : "Request"}
                detail={Requests.timeOf(request, now)}
                aside={<RequestStatusBadge request={request} />}
                to={Paths.request(request)}
              />
            ))}
          </List>
        </SheetSection>
      )}
    </>
  );
}

/** The props of what stands in the way of an extension. */
interface ExtensionObstacleProps {
  /** The resource of the grant. */
  readonly item: ResourceCatalogItem;
  /** The seconds the grant may still grow by, or nothing when its resource sets no limit. */
  readonly room: number | undefined;
  /** The pending request that keeps the member from extending the grant, when there is one. */
  readonly blocking: AccessRequestView | undefined;
}

/**
 * Says why active access may not be extended, or shows nothing when it may.
 *
 * An extension that waits already shows nothing either, as the requests
 * behind the grant list it.
 */
function ExtensionObstacle({ item, room, blocking }: ExtensionObstacleProps): ReactElement | null {
  if (blocking !== undefined && Requests.isExtension(blocking)) {
    return null;
  }
  if (room === 0) {
    return (
      <Notice kind="warning">
        This access already lasts {Resources.longest(item)}, the longest {item.name} allows.
      </Notice>
    );
  }
  if (item.policy?.openForRequests !== true) {
    return (
      <Notice kind="warning">
        {item.name} is closed for requests, so this access cannot be extended now.
      </Notice>
    );
  }
  return blocking === undefined ? null : (
    <BlockedSubmission ahead blocking={blocking} resource={item.name} />
  );
}

/** Names the time left before a moment of a grant, or nothing when it is not set. */
function leftBefore(moment: Timestamp | undefined, now: Date): string | undefined {
  return moment === undefined ? undefined : Durations.left(now, timestampDate(moment));
}

/** Lists the requests behind a grant, in the order the member sent them: the one that gave it, then its extensions. */
function requestsBehind(
  grant: AccessGrantView,
  requests: MyRequestsValue,
): readonly AccessRequestView[] {
  const first = requests.byId.get(grant.request?.uuid ?? "");
  const extensions = requests.extensionsByGrant.get(grant.id?.uuid ?? "") ?? [];
  return [...(first === undefined ? [] : [first]), ...extensions].sort(
    (left, right) =>
      Timestamps.secondsOf(left.whenSubmitted) - Timestamps.secondsOf(right.whenSubmitted),
  );
}
