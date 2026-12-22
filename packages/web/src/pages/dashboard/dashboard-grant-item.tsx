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
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { GrantTiming } from "../../features/grants/grant-timing.js";
import { useCatalog, useNow } from "../../features/member/member-context.js";
import { Paths } from "../../features/member/paths.js";
import { RecordNames } from "../../features/member/record-names.js";
import { ListItem } from "../../ui/list/list.js";

/** The props of a grant of the dashboard. */
interface DashboardGrantItemProps {
  /** The grant. */
  readonly grant: AccessGrantView;
  /** The detail under the name of the resource. */
  readonly detail: string | undefined;
}

/** Draws a grant of the dashboard: its resource, its access level, and its time. */
export function DashboardGrantItem({ grant, detail }: DashboardGrantItemProps): ReactElement {
  const catalog = useCatalog();
  const now = useNow();
  return (
    <ListItem
      title={RecordNames.resourceName(catalog, grant)}
      suffix={grant.accessLevel?.name}
      detail={detail}
      meter={<GrantTiming grant={grant} />}
      to={Paths.grant(grant, now)}
    />
  );
}
