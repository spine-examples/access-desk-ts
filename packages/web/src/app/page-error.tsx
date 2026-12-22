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
import { DocumentTitle } from "../ui/page/document-title.js";
import { PageHeader } from "../ui/page/page-header.js";
import { PageSurface } from "../ui/page/page-surface.js";
import { Notice } from "../ui/status/notice.js";

/**
 * Shows that a member's page failed, in place of the page.
 *
 * The frame around the page stays, so the menu still leads to the other
 * pages.
 */
export function PageError(): ReactElement {
  return (
    <PageSurface>
      <DocumentTitle page="Something went wrong" />
      <PageHeader title="Something went wrong" />
      <Notice kind="error">The page failed to show. Reload it to try again.</Notice>
    </PageSurface>
  );
}
