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
import { Requests } from "../../../domain/requests.js";
import { useNow } from "../../../features/member/member-context.js";
import { DetailList } from "../../../ui/list/detail-list.js";
import { SheetDone, SheetSection } from "../../../ui/sheet/sheet-section.js";

/** The props of a submitted request for access. */
interface RequestSubmittedProps {
  /** The request. */
  readonly request: AccessRequestView;
}

/** Shows a request the member submitted: that it went through, the stage it reached, and what it asks for. */
export function RequestSubmitted({ request }: RequestSubmittedProps): ReactElement {
  const now = useNow();
  return (
    <>
      <SheetDone title="Request submitted">{Requests.meaning(request.status)}</SheetDone>
      <SheetSection title="Your request">
        <DetailList
          details={[
            { name: "Access level", value: Requests.levelOf(request) ?? "Access" },
            { name: "Time", value: Requests.timeOf(request, now) },
            { name: "Justification", value: request.snapshot?.justification ?? "" },
          ]}
        />
      </SheetSection>
    </>
  );
}
