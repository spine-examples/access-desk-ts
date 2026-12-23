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
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { Sensitivity } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Resources } from "../../../domain/resources.js";
import { BlockedSubmission } from "../../../features/submission/submission-notice.js";
import { DetailList } from "../../../ui/list/detail-list.js";
import { SheetSection } from "../../../ui/sheet/sheet-section.js";
import { Notice } from "../../../ui/status/notice.js";
import { StatusTag } from "../../../ui/status/status-badge.js";
import type { Tone } from "../../../ui/status/tone.js";
import { ResourceRecords } from "./resource-records.js";

/** The tone of each data-sensitivity classification of a resource. */
const SENSITIVITY_TONES: Readonly<Record<Sensitivity, Tone>> = {
  [Sensitivity.S_UNSPECIFIED]: "neutral",
  [Sensitivity.INTERNAL]: "neutral",
  [Sensitivity.RESTRICTED]: "waiting",
  [Sensitivity.CONFIDENTIAL]: "danger",
};

/** The props of the details of a resource. */
interface ResourceDetailsProps {
  /** The resource. */
  readonly item: ResourceCatalogItem;
  /** The pending request that keeps the member from sending another one, when there is one. */
  readonly blocking: AccessRequestView | undefined;
}

/** Shows what a resource is, the rules of access to it, and what the member holds or asked for there. */
export function ResourceDetails({ item, blocking }: ResourceDetailsProps): ReactElement {
  const classification = Resources.classification(item);
  return (
    <>
      <RequestObstacle item={item} blocking={blocking} />
      <SheetSection title="Overview">
        <DetailList
          details={[
            { name: "Category", value: item.category },
            {
              name: "Sensitivity",
              value:
                classification === undefined ? (
                  "Not set"
                ) : (
                  <StatusTag
                    tone={SENSITIVITY_TONES[classification.sensitivity]}
                    hint={classification.meaning}
                  >
                    {classification.label}
                  </StatusTag>
                ),
            },
            { name: "Maximum duration", value: Resources.longest(item) },
          ]}
        />
      </SheetSection>
      <SheetSection title="Access levels">
        <DetailList
          details={Resources.levels(item).map((level) => ({
            name: level.name,
            value: level.description,
          }))}
        />
      </SheetSection>
      <ResourceRecords item={item} />
    </>
  );
}

/** Says why access to a resource may not be requested, or shows nothing when it may. */
function RequestObstacle({ item, blocking }: ResourceDetailsProps): ReactElement | null {
  if (item.policy?.openForRequests !== true) {
    return (
      <Notice kind="warning">
        This resource is closed for requests.
        <br />
        Its managers open it when it is ready.
      </Notice>
    );
  }
  return blocking === undefined ? null : (
    <BlockedSubmission ahead blocking={blocking} resource={item.name} />
  );
}
