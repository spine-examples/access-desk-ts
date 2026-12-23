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
import { settle } from "../../given/scripted-server.js";
import { LIBRARY, WAREHOUSE, answerWith, item } from "./given/live-list.js";
import { REQUEST, listed, opened } from "./given/use-live-lists.js";

describe("useLiveLists should", () => {
  it("follow the changes of all the lists through one subscription", async () => {
    const { server } = await opened();

    expect(server.subscriptions).toHaveLength(1);
    expect(server.subscriptions[0]?.watched()).toEqual([
      "accessdesk.resources.resource.ResourceCatalogItem",
      "accessdesk.resources.access.request.AccessRequestView by requester",
    ]);
  });

  it("read the items of each list once the subscription is on, in the order of the list", async () => {
    const { page, server, names, connect, answer } = await opened();
    expect(server.reads).toHaveLength(0);
    expect(names()).toBeUndefined();

    await connect();
    await answer(item(LIBRARY, "Library"), item(WAREHOUSE, "Data"));

    expect(names()).toEqual(["Data", "Library"]);
    expect(server.reads).toHaveLength(2);
    expect(page.result.current.lists.requests.items).toBeUndefined();
    expect(page.result.current.stale).toBe(false);
  });

  it("apply a change to the list it belongs to, and leave the others as they are", async () => {
    const { page, server, names, bring, drop } = await listed(item(WAREHOUSE, "Data"));
    const { requests } = page.result.current.lists;
    expect(requests.items?.map((request) => request.id?.uuid)).toEqual([REQUEST]);

    await bring(item(LIBRARY, "Library"));
    expect(names()).toEqual(["Data", "Library"]);

    await drop(WAREHOUSE);
    expect(names()).toEqual(["Library"]);
    expect(page.result.current.lists.requests).toBe(requests);
    expect(server.reads).toHaveLength(0);
  });

  it("read and subscribe once while the page shows the lists again and again", async () => {
    const { page, server } = await listed(item(WAREHOUSE, "Data"));

    page.rerender();
    await settle();

    expect(server.reads).toHaveLength(0);
    expect(server.subscriptions).toHaveLength(1);
  });

  it("read the lists again after a gap in the changes, and keep them shown meanwhile", async () => {
    const { server, names, loseChanges, answer } = await listed(item(WAREHOUSE, "Data"));

    await loseChanges();
    expect(server.reads).toHaveLength(2);
    expect(names()).toEqual(["Data"]);

    await answer(item(LIBRARY, "Library"));
    expect(names()).toEqual(["Library"]);
  });

  it("read the lists again after the subscription reconnects", async () => {
    const { server, names, connect, answer } = await listed(item(WAREHOUSE, "Data"));

    await connect();
    await answer(item(WAREHOUSE, "Warehouse"));

    expect(names()).toEqual(["Warehouse"]);
    expect(server.reads).toHaveLength(2);
  });

  it("keep the changes that came after the items were asked for", async () => {
    const { server, names, loseChanges, bring, drop, answer } = await listed(
      item(WAREHOUSE, "Data"),
      item(LIBRARY, "Library"),
    );
    await loseChanges();
    await bring(item(WAREHOUSE, "Warehouse"));
    await drop(LIBRARY);

    await answer(item(WAREHOUSE, "Data"), item(LIBRARY, "Library"));

    expect(names()).toEqual(["Warehouse"]);
    expect(server.reads).toHaveLength(2);
  });

  it("let an answer replace a change made before the items were asked for", async () => {
    const { names, loseChanges, bring, answer } = await listed(item(WAREHOUSE, "Data"));
    await bring(item(WAREHOUSE, "Warehouse"));

    await loseChanges();
    await answer(item(WAREHOUSE, "Analytics"));

    expect(names()).toEqual(["Analytics"]);
  });

  it("show nothing of a list before its items are read, not even a change", async () => {
    const { names, connect, bring, answer } = await opened();
    await connect();

    await bring(item(WAREHOUSE, "Warehouse"));
    expect(names()).toBeUndefined();

    await answer(item(LIBRARY, "Library"));
    expect(names()).toEqual(["Library", "Warehouse"]);
  });

  it("ignore the answer to a read another one replaced", async () => {
    const { server, names, loseChanges, answer } = await listed(item(WAREHOUSE, "Data"));
    await loseChanges();
    const [replaced] = server.reads;
    await loseChanges();
    await answer(item(LIBRARY, "Library"));

    await settle(() => replaced?.resolve(answerWith(item(WAREHOUSE, "Data"))));

    expect(names()).toEqual(["Library"]);
  });

  it("keep the items after a failed read, and mark them stale until a read succeeds", async () => {
    const { page, names, loseChanges, failRead, answer } = await listed(item(WAREHOUSE, "Data"));

    await loseChanges();
    await failRead();
    expect(names()).toEqual(["Data"]);
    expect(page.result.current.lists.catalog.failed).toBe(true);
    expect(page.result.current.stale).toBe(true);

    await loseChanges();
    await answer(item(LIBRARY, "Library"));
    expect(names()).toEqual(["Library"]);
    expect(page.result.current.lists.catalog.failed).toBe(false);
    expect(page.result.current.stale).toBe(false);
  });

  it("mark no list stale when the first read of it fails", async () => {
    const { page, names, connect, failRead } = await opened();

    await connect();
    await failRead();

    expect(names()).toBeUndefined();
    expect(page.result.current.lists.catalog.failed).toBe(true);
    expect(page.result.current.stale).toBe(false);
  });

  it("read the lists even if the subscription cannot start", async () => {
    const { page, names, stop, answer } = await opened();

    await stop();
    await answer(item(WAREHOUSE, "Data"));

    expect(names()).toEqual(["Data"]);
    expect(page.result.current.stale).toBe(true);
  });

  it("start a stopped subscription again, and read the lists anew", async () => {
    const { page, server, names, stop, connect, answer } = await listed(item(WAREHOUSE, "Data"));
    await stop();
    expect(page.result.current.stale).toBe(true);

    await settle(page.result.current.reconnect);
    expect(page.result.current.stale).toBe(false);
    expect(names()).toEqual(["Data"]);
    await connect();
    await answer(item(LIBRARY, "Library"));

    expect(names()).toEqual(["Library"]);
    expect(server.subscriptions).toHaveLength(2);
    expect(server.subscriptions[0]?.canceled).toBe(true);
  });

  it("cancel the subscription and read nothing once the page leaves", async () => {
    const { page, server, connect } = await listed(item(WAREHOUSE, "Data"));

    page.unmount();
    await connect();

    expect(server.subscriptions[0]?.canceled).toBe(true);
    expect(server.reads).toHaveLength(0);
  });
});
