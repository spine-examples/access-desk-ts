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
import { AccessDeskApi } from "../../src/api/access-desk-api.js";
import { serve } from "./given/access-desk-api.js";

describe("AccessDeskApi should", () => {
  it("not open while the page's server gives no address of the API", async () => {
    serve({ "/config.json": Response.json({}) });
    await expect(AccessDeskApi.open()).rejects.toThrow("no address of the application");

    serve({ "/config.json": Response.json({ apiUrl: "" }) });
    await expect(AccessDeskApi.open()).rejects.toThrow("no address of the application");

    serve({ "/config.json": new Response("", { status: 404 }) });
    await expect(AccessDeskApi.open()).rejects.toThrow("no address of the application");

    expect(() => AccessDeskApi.current).toThrow("before opening it");
  });

  it("send requests to the address the page's server gives, with no cookies", async () => {
    const asked = serve({
      "/config.json": Response.json({ apiUrl: "https://api.acme.example/" }),
      "https://api.acme.example/auth/options": Response.json({}),
    });

    await AccessDeskApi.open();
    const answer = await AccessDeskApi.current.fetch("/auth/options", { method: "POST" });

    expect(answer.status).toBe(200);
    expect(asked).toEqual([
      { address: "/config.json" },
      { address: "https://api.acme.example/auth/options", credentials: "omit" },
    ]);
  });
});
