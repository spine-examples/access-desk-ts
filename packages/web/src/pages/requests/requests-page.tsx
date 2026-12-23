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
import { RequestList } from "./request-list.js";

/**
 * Lists the member's requests that still wait for a check or a decision.
 *
 * The history of the requests that ended opens from the head of the page.
 */
export function RequestsPage(): ReactElement {
  return (
    <>
      <DocumentTitle page="My requests" />
      <RequestList listed="open" />
    </>
  );
}

/** Lists the member's requests that ended: approved, denied, canceled, or not submitted. */
export function RequestHistoryPage(): ReactElement {
  return (
    <>
      <DocumentTitle page="Request history" />
      <RequestList listed="history" />
    </>
  );
}
