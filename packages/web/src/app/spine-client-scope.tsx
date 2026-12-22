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

import { SpineClientProvider } from "@spine-event-engine/client-react";
import { BrowserSession, type ClientRequest } from "@spine-event-engine/client-web";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { AccessDeskApi } from "../api/access-desk-api.js";
import { useSession } from "../features/session/session-context.js";
import { Placeholder } from "../ui/status/placeholder.js";

/** The props of {@link SpineClientScope}. */
interface SpineClientScopeProps {
  /** The token of the session the requests are authenticated with. */
  readonly token: string;
  /** The ID of the signed-in person the requests are made on behalf of. */
  readonly person: string;
  /** The ID of the organization the requests are scoped to. */
  readonly organization: string;
  /** The components that send requests through the scope. */
  readonly children: ReactNode;
}

/**
 * Provides the signed-in person's request scope to the components inside.
 *
 * Scopes requests to the person's organization and authenticates them with
 * the session's token. Replaces and closes the client when the person, the
 * organization, or the token changes, and closes it when the scope goes. On
 * sign-out it closes before the session ends, so its subscriptions are
 * canceled while the token still works.
 */
export function SpineClientScope({
  token,
  person,
  organization,
  children,
}: SpineClientScopeProps): ReactElement {
  const [request, setRequest] = useState<ClientRequest>();
  const { closeOnSignOut } = useSession();
  useEffect(() => {
    const session = BrowserSession.bearer({ token });
    const client = AccessDeskApi.current.client(organization, session);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The client must be closed, so only the effect that closes it may open it, and the scope shows once it is open.
    setRequest(client.onBehalfOf(person));
    const close = () =>
      client
        .close()
        .catch(() => undefined)
        .finally(() => session.close())
        .catch(() => undefined);
    const forget = closeOnSignOut(close);
    return () => {
      forget();
      setRequest(undefined);
      void close();
    };
  }, [token, person, organization, closeOnSignOut]);
  return request === undefined ? (
    <Placeholder>Connecting…</Placeholder>
  ) : (
    <SpineClientProvider request={request}>{children}</SpineClientProvider>
  );
}
