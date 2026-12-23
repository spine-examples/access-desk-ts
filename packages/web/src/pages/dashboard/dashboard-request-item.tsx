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
import { useCatalog } from "../../features/member/member-context.js";
import { Paths } from "../../features/member/paths.js";
import { RecordNames } from "../../features/member/record-names.js";
import { RequestStatusBadge } from "../../features/requests/request-status-badge.js";
import { ListItem } from "../../ui/list/list.js";

/** The props of a request of the dashboard. */
interface DashboardRequestItemProps {
  /** The request. */
  readonly request: AccessRequestView;
  /** The detail under the name of the resource. */
  readonly detail: string;
}

/** Draws a request of the dashboard: its resource, the access it asks for, and where it stands. */
export function DashboardRequestItem({ request, detail }: DashboardRequestItemProps): ReactElement {
  const catalog = useCatalog();
  return (
    <ListItem
      title={RecordNames.resourceName(catalog, request)}
      suffix={Requests.isExtension(request) ? "extension" : Requests.levelOf(request)}
      detail={detail}
      aside={<RequestStatusBadge request={request} />}
      to={Paths.request(request)}
    />
  );
}
