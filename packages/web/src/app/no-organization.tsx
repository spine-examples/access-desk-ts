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
import { useSignedIn } from "../features/session/session-context.js";
import { Button } from "../ui/button/button.js";
import { DocumentTitle } from "../ui/page/document-title.js";
import { CenteredLayout } from "../ui/page/centered/centered-layout.js";

/** Shows a person who belongs to no organization the reason they see nothing. */
export function NoOrganization(): ReactElement {
  const { info, signOut } = useSignedIn();
  return (
    <CenteredLayout
      title="No organization yet"
      lead={`${info.person.email} is in no organization yet. An organization administrator registers people by their work address. Sign in with that account, or again once you are registered.`}
    >
      <DocumentTitle page="No organization yet" />
      <div>
        <Button
          look="filled"
          onClick={() => {
            void signOut();
          }}
        >
          Sign out
        </Button>
      </div>
    </CenteredLayout>
  );
}
