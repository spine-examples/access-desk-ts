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

import { ConnectError, type Code } from "@connectrpc/connect";
import {
  SubscriptionActivationTimeoutError,
  type ClientRequest,
} from "@spine-event-engine/client-web";
import { renderHook, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { AccessCommands } from "../../../../src/api/commands/access-commands.js";
import { useCommand } from "../../../../src/api/commands/use-command.js";
import { ScriptedServer, connectedTo } from "../../../given/scripted-server.js";
import { PENDING_REQUEST, cancellation, visitMock } from "../../mock/given/mock-api.js";

/** Shows a page that cancels the pending request of John Doe through a server. */
function cancelingThrough(request: ClientRequest) {
  const page = renderHook(() => useCommand(AccessCommands.cancel), {
    wrapper: connectedTo(request),
    reactStrictMode: true,
  });
  return {
    ...page,
    cancel: () => {
      page.result.current.send(cancellation(PENDING_REQUEST));
    },
  };
}

/** Shows a page that cancels a request, and a server that answers as a test tells it to. */
export function canceling() {
  const server = new ScriptedServer();
  return { server, page: cancelingThrough(server.request) };
}

/** Shows a page that cancels a request at the mock of the Access Desk API. */
export function cancelingAtMock() {
  return cancelingThrough(visitMock().request);
}

/** Builds the error of a subscription that did not start in time. */
export function neverSubscribed() {
  return new SubscriptionActivationTimeoutError();
}

/** Builds the error of a gateway that refuses the person. */
export function refusedByGateway(code: Code) {
  return new ConnectError("The gateway refused the request.", code);
}

/** Waits until the sending of a command ends with its outcome. */
export async function waitUntilEnded(result: {
  readonly current: { readonly sending: { readonly status: string } };
}) {
  await waitFor(() => {
    expect(result.current.sending.status).toBe("ended");
  });
}
