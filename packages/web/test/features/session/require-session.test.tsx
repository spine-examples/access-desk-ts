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

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { answerRoutes } from "../../given/scripted-api.js";
import { settle } from "../../given/scripted-server.js";
import { SIGNED_IN, openTab } from "./given/session.js";

describe("RequireSession should", () => {
  it("show a page to a signed-in person", () => {
    openTab(SIGNED_IN, "/catalog");

    expect(screen.getByRole("heading", { name: "A page for signed-in people" })).toBeDefined();
  });

  it("lead a signed-out person to the sign-in page, with the page they opened", async () => {
    answerRoutes({ "/auth/options": [200, { external: [] }] });
    const { router } = openTab({ kind: "signedOut" }, "/catalog?find=data");
    await settle();

    expect(router.state.location.pathname).toBe("/sign-in");
    expect(router.state.location.state).toEqual({ opened: "/catalog?find=data" });
  });
});
