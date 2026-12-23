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

import type { ClientRequest } from "@spine-event-engine/client-web";
import type { ReactElement, ReactNode } from "react";
import { MemberProvider } from "../../../../src/features/member/member-provider.js";
import { JOHN_DOE, ORGANIZATION } from "../../../api/mock/given/mock-api.js";
import { connectedTo } from "../../../given/scripted-server.js";

/** Builds the component that shows what a test shows to John Doe, with their records read through a client. */
export function asJohnDoe(request: ClientRequest) {
  const Connected = connectedTo(request);
  return function Member({ children }: { readonly children: ReactNode }): ReactElement {
    return (
      <Connected>
        <MemberProvider
          person={{
            id: JOHN_DOE,
            email: "john.doe@acme.example",
            name: "John Doe",
            picture: null,
          }}
          organization={{ id: ORGANIZATION, name: "Acme Corp", role: "member" }}
        >
          {children}
        </MemberProvider>
      </Connected>
    );
  };
}
