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
import { ButtonLink } from "../ui/button/button.js";
import { DocumentTitle } from "../ui/page/document-title.js";
import { CenteredLayout } from "../ui/page/centered/centered-layout.js";

/**
 * Shows that a page outside the frame of a member's pages failed, or the frame itself.
 *
 * Nothing of the application stays around it, so it leads to the start.
 */
export function RouteError(): ReactElement {
  return (
    <CenteredLayout
      title="Something went wrong"
      lead="The page failed to show. Reload it to try again."
    >
      <DocumentTitle page="Something went wrong" />
      <div>
        <ButtonLink to="/" look="filled">
          Go to the start
        </ButtonLink>
      </div>
    </CenteredLayout>
  );
}
