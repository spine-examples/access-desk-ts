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

import { afterEach, describe, expect, it } from "vitest";
import { TabSession } from "../../../src/features/session/tab-session.js";
import { answerRoutes } from "../../given/scripted-api.js";
import {
  SIGNED_IN,
  SOMEONE,
  address,
  comeBackFromProvider,
  keepToken,
  keptToken,
  leaveAddress,
} from "./given/session.js";

describe("TabSession should", () => {
  afterEach(leaveAddress);

  it("find no session in a new tab, and ask for none", async () => {
    const asked = answerRoutes({});

    expect(await TabSession.open()).toEqual({ kind: "signedOut" });
    expect(asked).toEqual([]);
  });

  it("restore the session whose token the tab keeps", async () => {
    keepToken("kept");
    const asked = answerRoutes({ "/auth/session": [200, SOMEONE] });

    expect(await TabSession.open()).toEqual(SIGNED_IN);
    expect(asked).toEqual([{ path: "/auth/session", token: "Bearer kept" }]);
    expect(keptToken()).toBe("kept");
  });

  it("finish a sign-in, and open the page the signed-out person asked for", async () => {
    comeBackFromProvider("/requests?find=data");
    answerRoutes({
      "/auth/external/complete": [200, { token: "issued" }],
      "/auth/session": [200, SOMEONE],
    });

    expect(await TabSession.open()).toEqual({ ...SIGNED_IN, token: "issued" });
    expect(keptToken()).toBe("issued");
    expect(address()).toBe("/requests?find=data");
  });

  it("tell that a sign-in did not finish, and take its answer out of the address", async () => {
    comeBackFromProvider();
    answerRoutes({ "/auth/external/complete": [401, {}] });

    expect(await TabSession.open()).toEqual({
      kind: "signedOut",
      problem: "Signing in did not finish. Try again.",
    });
    expect(address()).toBe("/");
  });

  it("tell that a canceled sign-in did not finish, and keep the page the person asked for", async () => {
    comeBackFromProvider("/requests?find=data", "error=access_denied&state=state");
    const asked = answerRoutes({});

    expect(await TabSession.open()).toEqual({
      kind: "signedOut",
      problem: "Signing in did not finish. Try again.",
    });
    expect(address()).toBe("/requests?find=data");
    expect(asked).toEqual([]);
  });

  it("forget a token the API refuses", async () => {
    keepToken("expired");
    answerRoutes({ "/auth/session": [401, {}] });

    expect(await TabSession.open()).toEqual({ kind: "signedOut" });
    expect(keptToken()).toBeNull();
  });

  it("keep a token the API could not check, so loading the page again checks it again", async () => {
    keepToken("kept");
    answerRoutes({});

    expect(await TabSession.open()).toEqual({
      kind: "signedOut",
      problem: "Access Desk is not available right now. Reload the page to try again.",
    });
    expect(keptToken()).toBe("kept");
  });
});
