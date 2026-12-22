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
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { Requests } from "./requests.js";
import { Moments, Timestamps } from "./time.js";

/** The state of a grant of access at a moment. */
export type GrantState = "active" | "later" | "ended" | "revoked";

/** The grants of access a person holds, as the pages show them. */
export const Grants = {
  /**
   * Finds where a grant stands at a moment.
   *
   * A grant gives access from its start until its end, unless it was revoked.
   */
  stateOf(grant: AccessGrantView, now: Date): GrantState {
    if (grant.revoked) {
      return "revoked";
    }
    const start = Timestamps.toDate(grant.start);
    const end = Timestamps.toDate(grant.end);
    if (end === undefined || end <= now) {
      return "ended";
    }
    return start !== undefined && start > now ? "later" : "active";
  },

  /** Checks whether a grant ended or was revoked, so it gives no access any more. */
  hasEnded(grant: AccessGrantView, now: Date): boolean {
    const state = Grants.stateOf(grant, now);
    return state === "ended" || state === "revoked";
  },

  /**
   * Says where a grant stands in a sentence: until when it lasts, when it starts, or how it ended.
   *
   * The time an extension asks for follows, with where the extension stands.
   *
   * @param grant the grant
   * @param now the current moment
   * @param waiting the extension request of the grant that waits for a check or a decision
   * @returns the words, such as `Active until today, 16:50.`
   */
  standing(grant: AccessGrantView, now: Date, waiting?: AccessRequestView): string {
    const start = Timestamps.toDate(grant.start);
    const end = Timestamps.toDate(grant.end);
    switch (Grants.stateOf(grant, now)) {
      case "active": {
        const held =
          end === undefined ? "Active." : `Active until ${Moments.inSentence(end, now)}.`;
        return waiting === undefined ? held : `${held} ${Requests.summary(waiting, now)}`;
      }
      case "later":
        return start === undefined ? "Scheduled." : `Starts ${Moments.inSentence(start, now)}.`;
      case "revoked":
        return "A manager revoked it before its end.";
      case "ended":
        return end === undefined ? "Ended." : `Ended ${Moments.inSentence(end, now)}.`;
    }
  },

  /** Names the period of a grant, or nothing while it has no start or no end. */
  periodOf(grant: AccessGrantView, now: Date): string | undefined {
    return grant.start === undefined || grant.end === undefined
      ? undefined
      : Moments.period(timestampDate(grant.start), timestampDate(grant.end), now);
  },

  /**
   * Finds the share of a grant's period that has passed, from 0 to 1.
   *
   * With the end its extension asks for, the period runs to that end.
   */
  used(grant: AccessGrantView, now: Date, until?: Date): number {
    if (grant.start === undefined || grant.end === undefined) {
      return 0;
    }
    const start = timestampDate(grant.start).getTime();
    const end = (until ?? timestampDate(grant.end)).getTime();
    return end <= start ? 1 : Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
  },

  /**
   * Finds the share of the time up to the end an extension asks for that lies after the grant's end.
   *
   * The time runs from the grant's start, and an end no later than the
   * grant's own adds nothing.
   */
  added(grant: AccessGrantView, until: Date): number {
    if (grant.start === undefined || grant.end === undefined) {
      return 0;
    }
    const start = timestampDate(grant.start).getTime();
    const end = timestampDate(grant.end).getTime();
    const last = until.getTime();
    return last <= end ? 0 : (last - end) / (last - start);
  },

  /** Finds the moment a grant ended or ends: its revocation, or the end of its period. */
  endedAt(grant: AccessGrantView): Timestamp | undefined {
    return grant.whenRevoked ?? grant.end;
  },

  /** Finds the latest moment a grant changed: its granting, its latest extension, or its revocation. */
  updated(grant: AccessGrantView): Timestamp | undefined {
    return Timestamps.latest(grant.whenGranted, grant.whenExtended, grant.whenRevoked);
  },
};
