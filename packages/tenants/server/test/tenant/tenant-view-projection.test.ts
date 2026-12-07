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

import { afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  actor,
  closeTenantsBlackBoxes,
  loadTenantsContext,
  tenantsBlackBox,
} from "../given/tenants-context.js";
import { awaitTenantView, givenTenantStorage, registerTenant } from "./given/tenant.js";

beforeAll(loadTenantsContext, 30_000);
afterEach(closeTenantsBlackBoxes);

describe("TenantViewProjection should", () => {
  describe("react on 'TenantRegistered', and", () => {
    it("list the tenant with the time it was registered", async () => {
      const box = await tenantsBlackBox(givenTenantStorage());
      const scope = box.onBehalfOf(actor);

      expect((await registerTenant(scope, "initech")).kind).toBe("ok");
      expect((await registerTenant(scope, "globex")).kind).toBe("ok");

      expect((await awaitTenantView(box, scope, "initech")).whenRegistered).toBeDefined();
      expect((await awaitTenantView(box, scope, "globex")).whenRegistered).toBeDefined();
    });
  });
});
