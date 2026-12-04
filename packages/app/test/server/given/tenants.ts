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

import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { TenantIndex } from "@spine-event-engine/server";
import { Client } from "pg";

import type { ServerStorage } from "./hosted.js";

type ServerDatabases = import("../../../dist/src/index.js").ServerDatabases;

// Imported from compiled output, like the contexts the server assembles.
type AppModule = typeof import("../../../dist/src/index.js");

/**
 * Counts the tables in the database of an organization.
 *
 * @param storage The storage of the application server.
 * @param organization The organization's identifier.
 * @returns The number of tables outside the catalogs of PostgreSQL.
 */
export async function tablesOf(storage: ServerStorage, organization: string): Promise<number> {
  const app: AppModule = await import("../../../dist/src/index.js");
  const client = new Client({
    connectionString: app.Storage.organizationDatabase(storage.settings, organization),
  });
  await client.connect();
  try {
    const counted = await client.query<{ count: string }>(
      "SELECT count(*) FROM information_schema.tables " +
        "WHERE table_schema NOT IN ('pg_catalog', 'information_schema')",
    );
    return Number(counted.rows[0]?.count ?? 0);
  } finally {
    await client.end();
  }
}

/**
 * Waits for an attempt that is to fail.
 *
 * @param attempt The attempt.
 * @returns The error it failed with, or `undefined` when it did not.
 */
export async function refusalOf(attempt: Promise<unknown>): Promise<Error | undefined> {
  try {
    await attempt;
    return undefined;
  } catch (error) {
    return error as Error;
  }
}

/**
 * Points the databases of an application server at a port where no
 * PostgreSQL server listens.
 *
 * @param storage The storage of the application server.
 * @returns The same databases, out of reach.
 */
export function outOfReach(storage: ServerStorage): ServerDatabases {
  const url = new URL(storage.settings.url);
  url.port = "1";
  return { ...storage.settings, url: url.toString() };
}

/**
 * Lists how many times the tenant index of a running application server keeps
 * an organization.
 *
 * @param index The tenant index.
 * @param organization The organization's identifier.
 * @returns The number of its tenants in the index.
 */
export async function keptTimes(
  index: Pick<TenantIndex, "all">,
  organization: string,
): Promise<number> {
  const tenants = await index.all();
  return tenants.filter(
    (tenant) => tenant.kind.case === "value" && tenant.kind.value === organization,
  ).length;
}

/** The `register-tenant` script of the application administrator. */
const REGISTER_TENANT = fileURLToPath(
  new URL("../../../scripts/administration/register-tenant.mjs", import.meta.url),
);

/** Runs the `register-tenant` script with the arguments, and returns how it ended. */
export function runRegisterTenant(
  ...args: string[]
): Promise<{ readonly code: number; readonly error: string }> {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [REGISTER_TENANT, ...args],
      { env: process.env },
      (failure, _output, error) => {
        const code = failure === null ? 0 : typeof failure.code === "number" ? failure.code : -1;
        resolve({ code, error });
      },
    );
  });
}
