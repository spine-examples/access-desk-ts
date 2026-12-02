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

/*
 * Registers the tenant of an organization, once the application administrator
 * has created the organization's database.
 *
 * Arguments:
 *
 * 1. The organization's identifier, such as `example-com`.
 *
 * Settings: `ACCESS_DESK_DATABASE_HOST`, `_PORT`, `_USER`, and `_PASSWORD`.
 *
 * Exit codes:
 *
 * - `0` once the tenant is registered, now or before;
 * - `1` when the identifier is refused, or the organization's database does
 *   not exist, with the reason on the standard error;
 * - `2` when no organization is named.
 *
 * Any other failure, such as a database server out of reach, ends it with the
 * error and its stack.
 */

import {
  Settings,
  Storage,
  TenantRegistration,
  TenantRegistrationRefused,
} from "../../dist/src/index.js";

const [organization] = process.argv.slice(2);
if (organization === undefined) {
  console.error("Name the organization whose tenant to register: register-tenant <organization>.");
  process.exitCode = 2;
} else {
  const settings = Settings.ofTenantRegistration(process.env);
  try {
    await TenantRegistration.register(Storage.serverDatabases(settings.database), organization);
    console.log(`The tenant of organization ${organization} is registered.`);
  } catch (error) {
    if (!(error instanceof TenantRegistrationRefused)) {
      throw error;
    }
    console.error(error.message);
    process.exitCode = 1;
  }
}
