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
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import {
  AccessPeriodSchema,
  type AccessPeriod,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/** The periods of access a request asks for. */
export const Periods = {
  /** Builds a period that lasts a duration from the moment a manager approves it. */
  fromApproval(seconds: number): AccessPeriod {
    return create(AccessPeriodSchema, {
      kind: { case: "immediateDuration", value: { seconds: BigInt(seconds) } },
    });
  },

  /** Builds a period from a set start to a set end. */
  scheduled(start: Date, end: Date): AccessPeriod {
    return create(AccessPeriodSchema, {
      kind: {
        case: "scheduled",
        value: { start: timestampFromDate(start), end: timestampFromDate(end) },
      },
    });
  },
};
