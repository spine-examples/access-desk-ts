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

import { describe, expect, it } from "vitest";
import { OpenedPage } from "../../../src/features/session/opened-page.js";

describe("OpenedPage should", () => {
  it("keep the page a signed-out person opened until it is taken once", () => {
    OpenedPage.remember("/requests?find=data");

    expect(OpenedPage.take()).toBe("/requests?find=data");
    expect(OpenedPage.take()).toBe("/");
  });

  it("forget the page of an earlier sign-in once the start page is opened", () => {
    OpenedPage.remember("/requests");
    OpenedPage.remember("/");

    expect(OpenedPage.take()).toBe("/");
  });

  it.each(["https://elsewhere.example", "//elsewhere.example", "/\\elsewhere.example"])(
    "lead to the start page instead of another site, such as `%s`",
    (page) => {
      OpenedPage.remember(page);

      expect(OpenedPage.take()).toBe("/");
      expect(OpenedPage.fromState({ opened: page })).toBe("/");
    },
  );

  it("read the page from the state of a location, or the start page from any other state", () => {
    expect(OpenedPage.fromState(OpenedPage.toState("/access?status=Active"))).toBe(
      "/access?status=Active",
    );
    expect(OpenedPage.fromState(OpenedPage.toState("/"))).toBe("/");
    expect(OpenedPage.fromState(null)).toBe("/");
    expect(OpenedPage.fromState({ opened: 1 })).toBe("/");
  });
});
