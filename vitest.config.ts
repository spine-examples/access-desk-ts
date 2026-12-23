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

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { configDefaults, defineConfig } from "vitest/config";

/**
 * The PostgreSQL server the tests create their databases on: the settings
 * `.env` holds, overridden by those the run sets.
 */
const settings = Object.fromEntries(
  Object.entries({
    ...(existsSync(".env") ? parseEnv(readFileSync(".env", "utf8")) : {}),
    ...process.env,
  }).filter(
    (setting): setting is [string, string] =>
      setting[0].startsWith("ACCESS_DESK_DATABASE_") && setting[1] !== undefined,
  ),
);

/**
 * The module that points the framework at the types of every message of
 * Access Desk, in the tests and in the servers they start.
 */
const APPLICATION_PROTO = fileURLToPath(
  new URL("./packages/testing/src/application-proto.ts", import.meta.url),
);

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "server",
          include: ["packages/*/test/**/*.test.ts", "packages/*/*/test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "packages/web/**"],
          // Each BlackBox test starts its own in-process server; running whole
          // test files in parallel starves delivery and makes multi-hop flows
          // flaky. Run files sequentially so each gets the CPU it needs.
          fileParallelism: false,
        },
      },
      // The tests of the web client show its components in a browser page jsdom stands in for.
      {
        extends: true,
        test: {
          name: "web",
          include: ["packages/web/test/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: ["packages/web/test/given/browser.ts"],
        },
      },
    ],
    // The tests keep their data in throwaway databases made on the server of
    // ACCESS_DESK_DATABASE_HOST.
    env: settings,
    execArgv: ["--import", APPLICATION_PROTO],
    // BlackBox tests drive asynchronous cross-entity delivery and use bounded
    // `eventually` waits; multi-hop reconciliation needs headroom over the 5s
    // default.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    server: {
      deps: {
        external: [/[/\\]dist[/\\]/],
      },
    },
  },
});
