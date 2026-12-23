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
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { Grants } from "../../domain/grants.js";
import { Requests } from "../../domain/requests.js";
import { Moments, Timestamps } from "../../domain/time.js";
import {
  useMyGrants,
  useMyRequests,
  useNow,
  type MyGrantsValue,
  type MyRequestsValue,
} from "../../features/member/member-context.js";
import { RecordNames } from "../../features/member/record-names.js";
import { RequestTones } from "../../features/requests/request-tones.js";
import type { IconName } from "../../ui/icon/icon.js";
import { StatusBadge, StatusBadges } from "../../ui/status/status-badge.js";
import type { Tone } from "../../ui/status/tone.js";

/** A badge of an access level of the member's at a resource: access they hold, or access they asked for. */
interface AccessBadge {
  /** The key of the badge among the others. */
  readonly key: string;
  /** The name of the access level. */
  readonly level: string;
  /** The tone of the badge. */
  readonly tone: Tone;
  /** The picture before the name, in place of the mark of the tone. */
  readonly mark?: IconName | undefined;
  /** The tone of the dot of an extension that waits. */
  readonly dot?: Tone | undefined;
  /** The hint of the badge. */
  readonly hint: string;
}

/** The access or the request a badge stands for, with the words its hint and another badge's hint say of it. */
interface AccessEntry extends AccessBadge {
  /** The words the hint of the first badge of the same level says of this entry. */
  readonly also: string;
}

/** The props of the member's access to a resource. */
interface ResourceAccessBadgesProps {
  /** The resource. */
  readonly item: ResourceCatalogItem;
}

/**
 * Shows the member's access to a resource and their open requests for it.
 *
 * Each badge names an access level, and its mark and color tell active,
 * scheduled, and requested access apart. A dot on active access tells that
 * its extension waits. The hint of each badge explains it. Active access
 * comes first, then the requests, then the scheduled access. Each level
 * shows once, as its first badge, and the hint of that badge names the rest
 * of the level. A resource that concerns the member in no way shows nothing.
 */
export function ResourceAccessBadges({ item }: ResourceAccessBadgesProps): ReactElement | null {
  const grants = useMyGrants();
  const requests = useMyRequests();
  const now = useNow();
  const badges = badgesOf(entriesOf(item, grants, requests, now));
  return badges.length === 0 ? null : (
    <StatusBadges>
      {badges.map(({ key, level, tone, mark, dot, hint }) => (
        <StatusBadge key={key} tone={tone} mark={mark} dot={dot} hint={hint}>
          {level}
        </StatusBadge>
      ))}
    </StatusBadges>
  );
}

/**
 * Lists one badge for each access level, the first one of the level.
 *
 * The hint of each badge says the hints of the rest of its level after its own.
 */
function badgesOf(entries: readonly AccessEntry[]): readonly AccessBadge[] {
  return [...Map.groupBy(entries, (entry) => entry.level).values()].flatMap(([first, ...rest]) =>
    first === undefined
      ? []
      : [{ ...first, hint: [first.hint, ...rest.map((entry) => entry.also)].join(" ") }],
  );
}

/** Lists the member's active access to a resource, their open requests for it, and their scheduled access to it. */
function entriesOf(
  item: ResourceCatalogItem,
  grants: MyGrantsValue,
  requests: MyRequestsValue,
  now: Date,
): readonly AccessEntry[] {
  const resource = item.id?.uuid ?? "";
  const held = grants.byResource.get(resource) ?? [];
  const active = held.filter((grant) => Grants.stateOf(grant, now) === "active");
  const later = held.filter((grant) => Grants.stateOf(grant, now) === "later");
  const extensionOf = (grant: AccessGrantView) =>
    requests.openExtensionByGrant.get(grant.id?.uuid ?? "");
  const extensions = active.map(extensionOf);
  const requested = (requests.byResource.get(resource) ?? []).filter(
    (request) => Requests.isOpen(request.status) && !extensions.includes(request),
  );
  return [
    ...active.map((grant): AccessEntry => {
      const extension = extensionOf(grant);
      return {
        key: `grant ${grant.id?.uuid ?? ""}`,
        level: grant.accessLevel?.name ?? "Access",
        tone: "done",
        dot: extension === undefined ? undefined : RequestTones.of(extension.status),
        hint: Grants.standing(grant, now, extension),
        also: alsoOf(Grants.standing(grant, now)),
      };
    }),
    ...requested.map((request): AccessEntry => ({
      key: `request ${request.id?.uuid ?? ""}`,
      level: RecordNames.levelOf(request, grants) ?? "Access",
      tone: RequestTones.of(request.status),
      hint: Requests.summary(request, now),
      also: alsoOf(Requests.askedFor(request, now)),
    })),
    ...later.map((grant): AccessEntry => {
      const scheduled = scheduledWords(grant, now);
      return {
        key: `grant ${grant.id?.uuid ?? ""}`,
        level: grant.accessLevel?.name ?? "Access",
        tone: "progress",
        mark: "clock",
        hint: scheduled,
        also: alsoOf(scheduled),
      };
    }),
  ];
}

/** Describes in a sentence the time scheduled access lasts, such as `Scheduled from 14 Dec, 09:00 until 18 Dec, 09:00.` */
function scheduledWords(grant: AccessGrantView, now: Date): string {
  const start = Timestamps.toDate(grant.start);
  const end = Timestamps.toDate(grant.end);
  return start === undefined || end === undefined
    ? "Scheduled."
    : `Scheduled from ${Moments.inSentence(start, now)} until ${Moments.inSentence(end, now)}.`;
}

/** Turns a sentence about access into the words another badge's hint says of it, such as `Also scheduled from…`. */
function alsoOf(sentence: string): string {
  return `Also ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`;
}
