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
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { RequestAlreadyDecidedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import type { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { openHolding, requestOf, RESOURCE } from "../../../app/given/records.js";
import { panel, pressIn } from "../../../app/given/workspace.js";
import { settle } from "../../../given/scripted-server.js";

/** The ID of the approved request of John Doe for the source repositories. */
export const APPROVED_REQUEST = "c0000000-0000-4000-8000-000000000002";

/** Opens a pending request of a member, and cancels it. */
export async function cancelPending() {
  const request = requestOf("Read");
  const server = await openHolding(`/requests?request=${request.id?.uuid ?? ""}`, {
    resources: [RESOURCE],
    requests: [request],
  });
  const details = await panel("Request details");
  await pressIn(details, "Cancel request");
  await pressIn(await panel("Cancel this request?"), "Cancel request");
  await settle(() => server.postings[0]?.accept());
  return {
    details,
    /** Rejects the canceling of the request, which reached another status meanwhile. */
    rejectAt: async (status: AccessRequestStatus) => {
      await settle(() =>
        server.subscriptions[0]?.bring(AccessRequestViewSchema, { ...request, status }),
      );
      await settle(() =>
        server.postings[0]?.end(create(RequestAlreadyDecidedSchema, { id: request.id })),
      );
    },
  };
}
