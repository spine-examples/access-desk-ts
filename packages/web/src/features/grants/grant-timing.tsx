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
import { StatusWords } from "../../ui/status/status-badge.js";
import { TimeBar } from "../../ui/status/time-bar.js";
import { WithHint } from "../../ui/status/with-hint.js";
import { useMyRequests, useNow } from "../member/member-context.js";
import { RequestTones } from "../requests/request-tones.js";
import { GrantTimes, type GrantTime } from "./grant-times.js";

/** The props of the time of a grant. */
interface GrantTimingProps {
  /** The grant. */
  readonly grant: AccessGrantView;
}

/**
 * Draws the time of a grant: the time left of active access with the share of it that passed, or the time before scheduled access starts.
 *
 * The time an extension asks for follows the time left, and is hatched at
 * the end of the share. The hint names the moment the access ends or starts,
 * and the end the extension asks for with where it stands.
 */
export function GrantTiming({ grant }: GrantTimingProps): ReactElement {
  const { hint } = useGrantTime(grant);
  return (
    <WithHint hint={hint}>
      <GrantTimeWords grant={grant} />
      <GrantTimeBar grant={grant} />
    </WithHint>
  );
}

/** The props of the words of the time of a grant. */
interface GrantTimeWordsProps {
  /** The grant. */
  readonly grant: AccessGrantView;
  /** Whether the words go on after others in a sentence, and so start in lower case. */
  readonly inSentence?: boolean;
}

/** Draws the words of the time of a grant, and the time an extension asks for after them in its color. */
export function GrantTimeWords({ grant, inSentence = false }: GrantTimeWordsProps): ReactElement {
  const { words, added } = useGrantTime(grant);
  return (
    <>
      {inSentence ? `${words.charAt(0).toLowerCase()}${words.slice(1)}` : words}
      {added === undefined ? null : (
        <>
          {" "}
          <StatusWords tone={RequestTones.of(added.status)}>+{added.length}</StatusWords>
        </>
      )}
    </>
  );
}

/** The props of the bar of the time of a grant. */
interface GrantTimeBarProps {
  /** The grant. */
  readonly grant: AccessGrantView;
}

/**
 * Draws the share of the time of active access that passed as a bar, or nothing for access that has not started.
 *
 * The time an extension asks for is hatched at the end of the bar.
 */
export function GrantTimeBar({ grant }: GrantTimeBarProps): ReactElement | null {
  const { words, used, added } = useGrantTime(grant);
  if (used === undefined) {
    return null;
  }
  return added === undefined ? (
    <TimeBar used={used} label={words} />
  ) : (
    <TimeBar
      used={used}
      label={`${words}, ${added.length} more requested`}
      added={{ share: added.share, tone: RequestTones.of(added.status) }}
    />
  );
}

/** Returns the time of a grant now, with the time its extension that waits asks for. */
function useGrantTime(grant: AccessGrantView): GrantTime {
  const now = useNow();
  const { openExtensionByGrant } = useMyRequests();
  return GrantTimes.of(grant, openExtensionByGrant.get(grant.id?.uuid ?? ""), now);
}
