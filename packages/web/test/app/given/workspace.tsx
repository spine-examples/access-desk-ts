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

import type { Client, ClientRequest } from "@spine-event-engine/client-web";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";
import { MockApi, type MockAccessDeskApi } from "../../../src/api/mock/mock-api.js";
import type { MockPace } from "../../../src/api/mock/pace.js";
import { routes } from "../../../src/app/routes.js";
import { SessionProvider } from "../../../src/features/session/session-provider.js";
import type { SessionState } from "../../../src/features/session/session-context.js";
import { TabSession } from "../../../src/features/session/tab-session.js";
import { SIGNED_IN, SOMEONE, keepToken } from "../../features/session/given/session.js";
import { talkTo } from "../../given/scripted-api.js";
import { settle } from "../../given/scripted-server.js";

/** The pauses that leave the requests undecided while a test runs. */
const NO_DECISIONS: MockPace = { answer: 0, step: 0, decision: 3_600_000 };

/** The mocks the tests started. */
const mocks: MockAccessDeskApi[] = [];

/** Stops the mocks the tests started. */
export function stopMocks() {
  for (const mock of mocks.splice(0)) {
    mock.close();
  }
}

/** Starts the mock, and signs John Doe in to it. */
function startMock(pace: MockPace) {
  const api = MockApi.start(pace);
  mocks.push(api);
  talkTo(api);
  keepToken("mock-session.john-doe");
  return TabSession.open();
}

/** A part of the application the browser loads apart from the rest: a page of a member, or the frame of their pages. */
type LoadedPart = "page" | "frame";

/** Copies the routes, so that loading a part of the application fails. */
function breakIn(tree: readonly RouteObject[], broken: LoadedPart): RouteObject[] {
  return tree.map((route) => {
    const part: LoadedPart = route.children === undefined ? "page" : "frame";
    return {
      ...route,
      ...(route.lazy !== undefined && part === broken
        ? { lazy: () => Promise.reject(new Error("The file is gone.")) }
        : {}),
      ...(route.children === undefined ? {} : { children: breakIn(route.children, broken) }),
    } as RouteObject;
  });
}

/** Opens a page of the application in a tab with a session. */
async function openIn(session: SessionState, page: string, tree = routes) {
  const router = createMemoryRouter(tree, { initialEntries: [page] });
  await act(async () => {
    render(
      <SessionProvider initial={session}>
        <RouterProvider router={router} />
      </SessionProvider>,
    );
    await Promise.resolve();
  });
  // The first page a test file opens also loads the modules of the pages.
  await screen.findByRole("heading", { level: 1 }, { timeout: 10_000 });
  await settle();
  return router;
}

/** Opens a page of the application over the mock as John Doe, and waits until the lists are read. */
export async function openAtMock(page: string, pace: MockPace = NO_DECISIONS) {
  return openIn(await startMock(pace), page);
}

/** Opens a page of the application over the mock as John Doe, while a part of the application fails to load. */
export async function openBroken(broken: LoadedPart, page: string) {
  return openIn(await startMock(NO_DECISIONS), page, breakIn(routes, broken));
}

/**
 * Opens a page of the application whose Spine services answer as a test tells them to.
 *
 * The routes of a session answer with a status, the one of success unless told otherwise.
 */
export async function openOver(request: ClientRequest, page: string, status = 200) {
  talkTo({
    fetch: (path) =>
      Promise.resolve(
        path === "/auth/options" ? Response.json({ external: [] }) : Response.json({}, { status }),
      ),
    client: () =>
      ({ onBehalfOf: () => request, close: () => Promise.resolve() }) as unknown as Client,
  });
  return openIn(SIGNED_IN, page);
}

/** Opens a page of the application as a person who belongs to no organization. */
export function openWithoutOrganization(page: string) {
  return openIn(
    { kind: "signedIn", token: "kept", info: { ...SOMEONE, organization: null } },
    page,
  );
}

/** Finds the panel beside the page by its title. */
export function panel(title: string) {
  return screen.findByRole("dialog", { name: title });
}

/** Presses a button of a part of the page. */
export async function pressIn(part: HTMLElement, button: string) {
  await settle(() => {
    fireEvent.click(within(part).getByRole("button", { name: button }));
  });
}

/** Follows a link of a part of the page. */
export async function followIn(part: HTMLElement, link: string | RegExp) {
  const found = await within(part).findByRole("link", { name: link });
  await settle(() => {
    fireEvent.click(found);
  });
}

/** Fills a field of a part of the page. */
export async function fillIn(part: HTMLElement, field: string | RegExp, value: string) {
  await settle(() => {
    fireEvent.change(within(part).getByLabelText(field), { target: { value } });
  });
}

/** Lists the names of the rows of the table a page shows. */
export function rowsShown() {
  return screen
    .queryAllByRole("rowheader")
    .map((header) => within(header).getByRole("button").textContent);
}

/** Reads the value of a detail a part of the page shows. */
export function detailIn(part: HTMLElement, name: string) {
  return within(part).getByText(name, { selector: "dt" }).nextElementSibling?.textContent;
}

/** Lists the lines of a part of a panel, each by its text. */
export function linesIn(part: HTMLElement, title: string) {
  const heading = within(part).getByRole("heading", { name: title });
  const section = heading.closest("section") ?? part;
  return within(section)
    .getAllByRole("listitem")
    .map((line) => line.textContent);
}
