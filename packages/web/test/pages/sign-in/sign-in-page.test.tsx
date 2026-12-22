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

import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { OpenedPage } from "../../../src/features/session/opened-page.js";
import { SIGNED_IN, leaveAddress, openTab } from "../../features/session/given/session.js";
import { answerRoutes } from "../../given/scripted-api.js";
import { settle } from "../../given/scripted-server.js";
import { googleButton, openSignIn, signInWithGoogle } from "./given/sign-in.js";

describe("SignInPage should", () => {
  afterEach(leaveAddress);

  it("tell only that Access Desk is not available when the providers cannot be read", async () => {
    answerRoutes({});
    openTab({ kind: "signedOut", problem: "Your session ended. Sign in again." }, "/");
    await settle();

    expect(screen.getAllByRole("alert").map((notice) => notice.textContent)).toEqual([
      "Access Desk is not available right now. Reload the page to try again.",
    ]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("show the problem the session was found with", async () => {
    answerRoutes({ "/auth/options": [200, { external: [] }] });
    openTab({ kind: "signedOut", problem: "Signing in did not finish. Try again." }, "/");
    await settle();

    expect(screen.getByText("Signing in did not finish. Try again.")).toBeDefined();
  });

  it("send the browser to the provider, and keep the page the person opened", async () => {
    await openSignIn({ "/auth/external/start": [200, { authorizationUrl: "#at-the-provider" }] });

    await signInWithGoogle();

    await waitFor(() => {
      expect(window.location.hash).toBe("#at-the-provider");
    });
    expect(OpenedPage.take()).toBe("/requests");
  });

  it("keep the button busy until the sign-in starts, and then tell why it cannot", async () => {
    const answer = Promise.withResolvers<readonly [number, object]>();
    await openSignIn({ "/auth/external/start": answer.promise });

    await signInWithGoogle();
    expect(googleButton().getAttribute("aria-busy")).toBe("true");

    answer.resolve([500, {}]);
    expect(
      await screen.findByText("Signing in through Google cannot start now. Try again."),
    ).toBeDefined();
    await waitFor(() => {
      expect(googleButton().getAttribute("aria-busy")).not.toBe("true");
    });
  });

  it("send a signed-in person on to the start page", () => {
    const { router } = openTab(SIGNED_IN, "/sign-in");

    expect(router.state.location.pathname).toBe("/");
  });
});
