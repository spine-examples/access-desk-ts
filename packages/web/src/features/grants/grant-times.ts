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

import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Grants } from "../../domain/grants.js";
import { Requests } from "../../domain/requests.js";
import { Durations, Timestamps } from "../../domain/time.js";

/** The time an extension asks to add after the end of a grant. */
export interface AddedTime {
  /** The end the extension asks for. */
  readonly until: Date;
  /** The length of the time added, such as `2 hours`. */
  readonly length: string;
  /** The share of the time up to the end the extension asks for that lies after the grant's end. */
  readonly share: number;
  /** The status of the extension request. */
  readonly status: AccessRequestStatus;
}

/** The time of a grant: the time left of active access, or the time before scheduled access starts. */
export interface GrantTime {
  /** The words of the time, such as `2 h left` or `Starts in 3 days`. */
  readonly words: string;
  /** The share of the time that passed, from 0 to 1, or nothing for access that has not started. */
  readonly used?: number | undefined;
  /** The time an extension that waits asks to add, or nothing without such an extension. */
  readonly added?: AddedTime | undefined;
  /**
   * The sentence that names the moment the access ends or starts.
   *
   * The end an extension asks for follows, with where the extension stands.
   */
  readonly hint: string;
}

/** The time of the member's grants, as the pages show it. */
export const GrantTimes = {
  /**
   * Finds the time of a grant at a moment.
   *
   * Active access counts the time left and the share of it that passed, and
   * scheduled access the time before it starts. The time an extension that
   * waits asks for counts only when it moves the end later.
   *
   * @param grant the grant
   * @param waiting the extension request of the grant that waits for a check or a decision
   * @param now the current moment
   * @returns the time of the grant
   */
  of(grant: AccessGrantView, waiting: AccessRequestView | undefined, now: Date): GrantTime {
    const hint = Grants.standing(grant, now, waiting);
    if (Grants.stateOf(grant, now) === "later") {
      return { words: `Starts in ${leftBefore(Timestamps.toDate(grant.start), now)}`, hint };
    }
    const end = Timestamps.toDate(grant.end);
    const added =
      waiting === undefined || end === undefined ? undefined : addedBy(waiting, grant, end);
    return {
      words: `${leftBefore(end, now)} left`,
      used: Grants.used(grant, now, added?.until),
      added,
      hint,
    };
  },
};

/** Names the time left before a moment, or says that none is left when the moment is not set. */
function leftBefore(moment: Date | undefined, now: Date): string {
  return Durations.left(now, moment ?? now);
}

/** Finds the time an extension asks to add after the end of a grant, or nothing when it asks for no later end. */
function addedBy(
  extension: AccessRequestView,
  grant: AccessGrantView,
  end: Date,
): AddedTime | undefined {
  const until = Requests.proposedEnd(extension);
  return until === undefined || until <= end
    ? undefined
    : {
        until,
        length: Durations.label((until.getTime() - end.getTime()) / 1000),
        share: Grants.added(grant, until),
        status: extension.status,
      };
}
