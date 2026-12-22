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
import { afterEach, describe, expect, it } from "vitest";
import { openAtMock, openBroken, openWithoutOrganization, stopMocks } from "./given/workspace.js";

describe("The routes should", () => {
  afterEach(stopMocks);

  it.each([
    ["/", "Dashboard"],
    ["/catalog", "Catalog"],
    ["/requests", "My requests"],
    ["/requests/history", "Request history"],
    ["/access", "My access"],
    ["/access/history", "Access history"],
    ["/elsewhere", "No such page"],
  ])("lead `%s` to the page `%s`", async (path, title) => {
    await openAtMock(path);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(document.title).toContain(title);
  });

  it("lead to another page by the menu, which counts the open requests", async () => {
    await openAtMock("/");
    const [link] = screen.getAllByRole("link", { name: /My requests/u });
    expect(link?.textContent).toContain("2");

    fireEvent.click(link ?? document.body);

    expect(await screen.findByRole("heading", { level: 1, name: "My requests" })).toBeDefined();
  });

  it("tell that a page failed inside the frame, so the menu leads to the others", async () => {
    await openBroken("page", "/catalog");

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeDefined();
    expect(screen.getAllByRole("link", { name: /My requests/u })).not.toHaveLength(0);
  });

  it("tell that the frame failed, and lead to the start", async () => {
    await openBroken("frame", "/catalog");

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Go to the start" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("link", { name: /My requests/u })).toBeNull();
  });

  it("tell a person of no organization why they see nothing", async () => {
    await openWithoutOrganization("/catalog");

    expect(screen.getByRole("heading", { name: "No organization yet" })).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lead to the sign-in page once the person signs out", async () => {
    const router = await openAtMock("/");

    fireEvent.click(screen.getByRole("button", { name: "Sign out", hidden: true }));

    expect(await screen.findByRole("heading", { name: "Access Desk" })).toBeDefined();
    expect(router.state.location.pathname).toBe("/sign-in");
  });
});
