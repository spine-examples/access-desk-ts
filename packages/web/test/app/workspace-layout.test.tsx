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

import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ResourceCatalogItemSchema } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import { answerWith, item, WAREHOUSE } from "../api/views/given/live-list.js";
import { ScriptedServer, settle } from "../given/scripted-server.js";
import { openOver, rowsShown } from "./given/workspace.js";

describe("WorkspaceLayout should", () => {
  it("tell that live updates stopped, and start them again", async () => {
    const server = new ScriptedServer();
    await openOver(server.request, "/catalog");
    await settle(() => server.subscriptions[0]?.reach("connected"));
    await settle(() => {
      for (const read of server.reads) {
        read.resolve(answerWith());
      }
    });
    expect(screen.queryByText(/Live updates stopped/u)).toBeNull();

    await settle(() => server.subscriptions[0]?.fail());
    expect(screen.getByText(/Live updates stopped/u)).toBeDefined();

    await settle(() => {
      fireEvent.click(screen.getByRole("button", { name: "Reconnect" }));
    });
    await settle(() => server.subscriptions.at(-1)?.reach("connected"));

    expect(server.subscriptions).toHaveLength(2);
    expect(screen.queryByText(/Live updates stopped/u)).toBeNull();
  });

  it("lead to the sign-in page once live updates stopped because the session ended", async () => {
    const server = new ScriptedServer();
    const router = await openOver(server.request, "/catalog", 401);
    expect(router.state.location.pathname).toBe("/catalog");

    await settle(() => server.subscriptions[0]?.fail());

    expect(router.state.location.pathname).toBe("/sign-in");
    expect(screen.getByText("Your session ended. Sign in again.")).toBeDefined();
  });

  it("tell that a list could not be read in place of the list", async () => {
    const server = new ScriptedServer();
    await openOver(server.request, "/catalog");
    expect(screen.getByText("Reading the catalog…")).toBeDefined();
    await settle(() => server.subscriptions[0]?.reach("connected"));

    await settle(() => {
      for (const read of server.reads) {
        read.reject(new Error("The network is down."));
      }
    });

    expect(
      screen.getByText("The catalog could not be read. Reload the page to try again."),
    ).toBeDefined();
  });

  it("show a list as soon as it is read, while the others are not", async () => {
    const server = new ScriptedServer();
    await openOver(server.request, "/catalog");

    await settle(() => server.subscriptions[0]?.reach("connected"));
    await settle(() =>
      server.reads
        .find((read) => read.kind === ResourceCatalogItemSchema.typeName)
        ?.resolve(answerWith(item(WAREHOUSE, "Warehouse"))),
    );

    expect(rowsShown()).toEqual(["Warehouse"]);
  });
});
