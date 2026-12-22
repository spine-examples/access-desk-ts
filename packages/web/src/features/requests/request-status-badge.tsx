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
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { Requests } from "../../domain/requests.js";
import { StatusBadge } from "../../ui/status/status-badge.js";
import { useNow, usePeople } from "../member/member-context.js";
import { RequestTones } from "./request-tones.js";

/** The props of the badge of the status of a request. */
interface RequestStatusBadgeProps {
  /** The request. */
  readonly request: AccessRequestView;
  /** The hint on the badge, in place of the sentence on where the request stands. */
  readonly hint?: string | undefined;
}

/**
 * Draws the status of a request for access as a badge.
 *
 * The color of the badge follows the part of its course the request is in.
 * Its hint says where the request stands: who decided it and when, or why it
 * ended.
 */
export function RequestStatusBadge({ request, hint }: RequestStatusBadgeProps): ReactElement {
  const people = usePeople();
  const now = useNow();
  return (
    <StatusBadge
      tone={RequestTones.of(request.status)}
      hint={hint ?? Requests.standing(request, people, now)}
    >
      {Requests.label(request.status)}
    </StatusBadge>
  );
}
