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
import { DocumentTitle } from "../../ui/page/document-title.js";
import { PageColumn, PageColumns } from "../../ui/page/page-columns.js";
import { PageHeader } from "../../ui/page/page-header.js";
import { PageSurface } from "../../ui/page/page-surface.js";
import { EndingSoonCard } from "./ending-soon-card.js";
import { OpenRequestsCard } from "./open-requests-card.js";
import { RecentlyFinishedCard } from "./recently-finished-card.js";
import { StartingSoonCard } from "./starting-soon-card.js";

/**
 * Shows the member's access beside their requests, as the menu lists them.
 *
 * The access that ends soon stands over the access that starts soon, and
 * the open requests over the requests that finished last.
 */
export function DashboardPage(): ReactElement {
  return (
    <PageSurface>
      <DocumentTitle page="Dashboard" />
      <PageHeader title="Dashboard" />
      <PageColumns>
        <PageColumn>
          <EndingSoonCard />
          <StartingSoonCard />
        </PageColumn>
        <PageColumn>
          <OpenRequestsCard />
          <RecentlyFinishedCard />
        </PageColumn>
      </PageColumns>
    </PageSurface>
  );
}
