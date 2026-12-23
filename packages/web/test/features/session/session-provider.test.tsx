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
import { SIGNED_IN, SOMEONE, keepToken, keptToken, openTab } from "./given/session.js";

describe("SessionProvider should", () => {
  it("close what depends on the session before ending it, and forget its token", async () => {
    keepToken("kept");
    const asked = answerRoutes({ "/auth/sign-out": [200, {}], "/auth/options": [200, {}] });
    const { read } = openTab(SIGNED_IN, "/");
    const askedAtClosing: number[] = [];
    read.session?.closeOnSignOut(() => {
      askedAtClosing.push(asked.length);
      return Promise.resolve();
    });

    await settle(() => void read.session?.signOut());

    expect(askedAtClosing).toEqual([0]);
    expect(asked[0]).toEqual({ path: "/auth/sign-out", token: "Bearer kept" });
    expect(keptToken()).toBeNull();
    expect(screen.getByRole("heading", { name: "Access Desk" })).toBeDefined();
  });

  it("sign out even when closing fails and the API does not answer", async () => {
    keepToken("kept");
    answerRoutes({});
    const { read } = openTab(SIGNED_IN, "/");
    read.session?.closeOnSignOut(() => Promise.reject(new Error("The network is down.")));

    await settle(() => void read.session?.signOut());

    expect(keptToken()).toBeNull();
    expect(screen.getByRole("heading", { name: "Access Desk" })).toBeDefined();
  });

  it("lead a person whose session ended to the sign-in page, with the reason and their page", async () => {
    keepToken("kept");
    answerRoutes({ "/auth/session": [401, {}], "/auth/options": [200, { external: [] }] });
    const { read, router } = openTab(SIGNED_IN, "/requests?find=data");

    await settle(() => void read.session?.recheck());

    expect(screen.getByText("Your session ended. Sign in again.")).toBeDefined();
    expect(router.state.location.state).toEqual({ opened: "/requests?find=data" });
    expect(keptToken()).toBeNull();
  });

  it("keep a session that still works, or that the API could not check", async () => {
    keepToken("kept");
    const answers: Record<string, [number, object]> = { "/auth/session": [200, SOMEONE] };
    answerRoutes(answers);
    const { read } = openTab(SIGNED_IN, "/");

    await settle(() => void read.session?.recheck());
    expect(read.session?.state).toBe(SIGNED_IN);

    answers["/auth/session"] = [503, {}];
    await settle(() => void read.session?.recheck());
    expect(read.session?.state).toBe(SIGNED_IN);
    expect(keptToken()).toBe("kept");
  });

  it("close nothing that asked not to be closed any more", async () => {
    answerRoutes({});
    const { read } = openTab(SIGNED_IN, "/");
    let closed = false;
    const leave = read.session?.closeOnSignOut(() => {
      closed = true;
      return Promise.resolve();
    });

    leave?.();
    await settle(() => void read.session?.signOut());

    expect(closed).toBe(false);
  });
});
