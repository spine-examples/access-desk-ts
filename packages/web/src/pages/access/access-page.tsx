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
import { GrantList } from "./grant-list.js";

/**
 * Lists the member's grants that give access now or start later.
 *
 * The history of the grants that ended or were revoked opens from the head
 * of the page.
 */
export function AccessPage(): ReactElement {
  return (
    <>
      <DocumentTitle page="My access" />
      <GrantList listed="current" />
    </>
  );
}

/** Lists the member's grants that ended or were revoked. */
export function AccessHistoryPage(): ReactElement {
  return (
    <>
      <DocumentTitle page="Access history" />
      <GrantList listed="history" />
    </>
  );
}
