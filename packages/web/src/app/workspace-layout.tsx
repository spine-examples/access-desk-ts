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

import { useEffect, type ReactElement } from "react";
import { Outlet } from "react-router";
import { Requests } from "../domain/requests.js";
import { useLiveUpdates, useMember, useMyRequests } from "../features/member/member-context.js";
import { MemberProvider } from "../features/member/member-provider.js";
import { useSignedIn } from "../features/session/session-context.js";
import { Button } from "../ui/button/button.js";
import { AppShell } from "../ui/shell/app-shell.js";
import { Notice } from "../ui/status/notice.js";
import { NoOrganization } from "./no-organization.js";
import { SpineClientScope } from "./spine-client-scope.js";

/**
 * Connects the signed-in person to their organization, and shows its pages.
 *
 * A person who belongs to no organization sees why, and may sign out.
 */
export function WorkspaceLayout(): ReactElement {
  const { token, info } = useSignedIn();
  if (info.organization === null) {
    return <NoOrganization />;
  }
  return (
    <SpineClientScope token={token} person={info.person.id} organization={info.organization.id}>
      <MemberProvider person={info.person} organization={info.organization}>
        <WorkspaceFrame />
      </MemberProvider>
    </SpineClientScope>
  );
}

/**
 * Draws the frame of the member's pages, with the page inside it.
 *
 * The menu counts the open requests, as their page and the dashboard do.
 *
 * The lists may be out of date once their live updates stopped, or once their
 * items could not be read again. The frame then says so above the page.
 * Reconnect starts the live updates again and reads the lists anew.
 *
 * The lists also stop once the session ended, so the session is checked again
 * then. An ended one leads to the sign-in page.
 */
function WorkspaceFrame(): ReactElement {
  const { person, organization } = useMember();
  const { signOut, recheck } = useSignedIn();
  const requests = useMyRequests();
  const { stale, reconnect } = useLiveUpdates();
  const open = requests.items?.filter((request) => Requests.isOpen(request.status)).length;
  useEffect(() => {
    if (stale) {
      void recheck();
    }
  }, [stale, recheck]);
  return (
    <AppShell
      destinations={[
        { to: "/", label: "Dashboard", icon: "dashboard" },
        { to: "/catalog", label: "Catalog", icon: "catalog" },
        { to: "/requests", label: "My requests", icon: "requests", count: open },
        { to: "/access", label: "My access", icon: "access" },
      ]}
      account={{
        name: person.name,
        email: person.email,
        organization: organization.name,
        picture: person.picture ?? undefined,
      }}
      alert={
        stale ? (
          <Notice kind="error">
            Live updates stopped, so the lists may be out of date.{" "}
            <Button look="text" onClick={reconnect}>
              Reconnect
            </Button>
          </Notice>
        ) : undefined
      }
      onSignOut={() => {
        void signOut();
      }}
    >
      <Outlet />
    </AppShell>
  );
}
