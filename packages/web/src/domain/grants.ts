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
import { Timestamps } from "./time.js";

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
    const start = grant.start === undefined ? undefined : timestampDate(grant.start);
    const end = grant.end === undefined ? undefined : timestampDate(grant.end);
    if (end === undefined || end <= now) {
      return "ended";
    }
    return start !== undefined && start > now ? "later" : "active";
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

  /** Finds the latest moment a grant changed: its granting, its latest extension, or its revocation. */
  updated(grant: AccessGrantView): Timestamp | undefined {
    return Timestamps.latest(grant.whenGranted, grant.whenExtended, grant.whenRevoked);
  },
};
