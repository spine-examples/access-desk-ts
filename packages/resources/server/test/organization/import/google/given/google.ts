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

import { setTimeout as sleep } from "node:timers/promises";

import type { Fetch } from "../../../../../src/organization/import/google/google-workspace-client.js";

/** The pages of every list a fake Google answers, by the address of the list. */
export type Workspace = ReadonlyMap<string, readonly Record<string, unknown>[]>;

/** A request a fake Google took. */
export interface TakenRequest {
  /** The address of the request, as it was sent, without its parameters. */
  readonly address: string;
  /** The parameters of the request. */
  readonly query: URLSearchParams;
  /** The `Authorization` header of the request. */
  readonly authorization: string | undefined;
}

/**
 * Builds the Workspace of `example.com`: two users, the first on two pages,
 * two groups, and a shared drive.
 */
export function workspaceOfExample(): Workspace {
  return new Map<string, Record<string, unknown>[]>([
    [
      "https://admin.googleapis.com/admin/directory/v1/users",
      [
        {
          users: [
            {
              primaryEmail: "olena@example.com",
              isAdmin: true,
              aliases: ["o.hrytsenko@example.com"],
            },
          ],
          nextPageToken: "second",
        },
        {
          users: [
            {
              primaryEmail: "petro@example.com",
              suspended: true,
              archived: false,
            },
          ],
        },
      ],
    ],
    [
      "https://admin.googleapis.com/admin/directory/v1/groups",
      [
        {
          groups: [
            {
              email: "prod-db-admins@example.com",
              name: "Production database admins",
              description: "Production access.",
            },
            { email: "all@example.com", name: "Everyone" },
          ],
        },
      ],
    ],
    [
      "https://admin.googleapis.com/admin/directory/v1/groups/prod-db-admins%40example.com/members",
      [{ members: [{ email: "olena@example.com", role: "OWNER", type: "USER" }] }],
    ],
    [
      "https://admin.googleapis.com/admin/directory/v1/groups/all%40example.com/members",
      [
        {
          members: [
            { email: "petro@example.com", role: "MEMBER", type: "USER" },
            { id: "C0example", role: "MEMBER", type: "CUSTOMER" },
          ],
        },
      ],
    ],
    [
      "https://www.googleapis.com/drive/v3/drives",
      [{ drives: [{ id: "0AFinance", name: "Finance reports" }] }],
    ],
    [
      "https://www.googleapis.com/drive/v3/files/0AFinance/permissions",
      [
        {
          permissions: [
            { emailAddress: " Olena@Example.com", type: "user", role: "organizer" },
            { emailAddress: "gone@example.com", type: "user", role: "reader", deleted: true },
            { type: "domain", role: "reader", domain: "example.com" },
          ],
        },
      ],
    ],
  ]);
}

/** A Google that answers the lists of one Workspace, without a network. */
export class FakeGoogle {
  /** The requests taken, in order. */
  readonly requests: TakenRequest[] = [];
  /** The statuses to answer instead of a list, by address, each with how many times. */
  readonly #refusals = new Map<string, { status: number; times: number }>();
  /** The delays before answering a list, by address, in milliseconds. */
  readonly #delays = new Map<string, number>();
  /** The addresses whose lists are answered with a body that is not JSON. */
  readonly #garbled = new Set<string>();
  /** The number of times a list is refused for being asked too often, by address. */
  readonly #limits = new Map<string, number>();

  constructor(private readonly workspace: Workspace) {}

  /** Sends a request to this fake instead of Google. */
  readonly fetch: Fetch = (request) => this.answer(request);

  /** Answers a list with a status instead of its pages. */
  refuse(address: string, status: number, times = Number.POSITIVE_INFINITY): void {
    this.#refusals.set(address, { status, times });
  }

  /** Answers a list only after a delay, unless the request is ended first. */
  delay(address: string, delayMs: number): void {
    this.#delays.set(address, delayMs);
  }

  /** Answers a list with a body that is not JSON. */
  garble(address: string): void {
    this.#garbled.add(address);
  }

  /** Refuses a list for being asked too often, as Google does when a quota is used up. */
  limit(address: string, times = Number.POSITIVE_INFINITY): void {
    this.#limits.set(address, times);
  }

  /** Answers one request. */
  private async answer(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const address = `${url.origin}${url.pathname}`;
    this.requests.push({
      address,
      query: url.searchParams,
      authorization: request.headers.get("authorization") ?? undefined,
    });
    const delayMs = this.#delays.get(address);
    if (delayMs !== undefined) {
      await sleep(delayMs, undefined, { signal: request.signal });
    }
    const refusal = this.#refusals.get(address);
    if (refusal !== undefined && refusal.times > 0) {
      refusal.times -= 1;
      return Response.json({ error: { code: refusal.status } }, { status: refusal.status });
    }
    const limited = this.#limits.get(address);
    if (limited !== undefined && limited > 0) {
      this.#limits.set(address, limited - 1);
      return Response.json(
        {
          error: {
            code: 403,
            errors: [{ domain: "usageLimits", reason: "userRateLimitExceeded" }],
          },
        },
        { status: 403 },
      );
    }
    if (this.#garbled.has(address)) {
      return new Response("<html>Not JSON</html>", {
        headers: { "content-type": "text/html" },
      });
    }
    const pages = this.workspace.get(address);
    if (pages === undefined) {
      return new Response(null, { status: 404 });
    }
    const page = url.searchParams.has("pageToken") ? pages[1] : pages[0];
    return Response.json(page ?? {});
  }
}
