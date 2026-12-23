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

import type { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Requests, type RequestPhase } from "../../domain/requests.js";
import type { Tone } from "../../ui/status/tone.js";

/** The tone of each part of the course of a request. */
const TONES: Readonly<Record<RequestPhase, Tone>> = {
  underWay: "progress",
  awaiting: "waiting",
  approved: "done",
  denied: "danger",
  closed: "neutral",
};

/** The colors the pages show requests for access in. */
export const RequestTones = {
  /** Finds the tone of a request of a status, by the part of its course the request is in. */
  of(status: AccessRequestStatus): Tone {
    return TONES[Requests.phase(status)];
  },
};
