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
import { ButtonLink } from "../../ui/button/button.js";
import { DocumentTitle } from "../../ui/page/document-title.js";
import { CenteredLayout } from "../../ui/page/centered/centered-layout.js";

/** Says there is no such page at an address of the application, and leads to the start. */
export function NotFoundPage(): ReactElement {
  return (
    <CenteredLayout title="No such page" lead="The address leads to no page of Access Desk.">
      <DocumentTitle page="No such page" />
      <div>
        <ButtonLink to="/" look="filled">
          Go to the start
        </ButtonLink>
      </div>
    </CenteredLayout>
  );
}
