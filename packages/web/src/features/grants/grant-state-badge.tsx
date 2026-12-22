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
import { Grants, type GrantState } from "../../domain/grants.js";
import type { IconName } from "../../ui/icon/icon.js";
import { StatusBadge } from "../../ui/status/status-badge.js";
import type { Tone } from "../../ui/status/tone.js";
import { useMyRequests, useNow } from "../member/member-context.js";
import { RequestTones } from "../requests/request-tones.js";

/** Each state of a grant, as its badge shows it. */
const STATES: Readonly<
  Record<
    GrantState,
    { readonly label: string; readonly tone: Tone; readonly mark?: IconName | undefined }
  >
> = {
  active: { label: "Active", tone: "done" },
  later: { label: "Scheduled", tone: "progress", mark: "clock" },
  ended: { label: "Ended", tone: "neutral" },
  revoked: { label: "Revoked", tone: "danger" },
};

/** The props of the badge of where a grant stands. */
interface GrantStateBadgeProps {
  /** The grant. */
  readonly grant: AccessGrantView;
}

/**
 * Draws where a grant stands as a badge: active, scheduled, ended, or revoked.
 *
 * Its hint names the moment that state began or ends. A dot on active access
 * marks an extension that waits, and the hint says what it asks for.
 */
export function GrantStateBadge({ grant }: GrantStateBadgeProps): ReactElement {
  const now = useNow();
  const { openExtensionByGrant } = useMyRequests();
  const waiting = openExtensionByGrant.get(grant.id?.uuid ?? "");
  const state = Grants.stateOf(grant, now);
  const { label, tone, mark } = STATES[state];
  return (
    <StatusBadge
      tone={tone}
      mark={mark}
      dot={
        state === "active" && waiting !== undefined ? RequestTones.of(waiting.status) : undefined
      }
      hint={Grants.standing(grant, now, waiting)}
    >
      {label}
    </StatusBadge>
  );
}
