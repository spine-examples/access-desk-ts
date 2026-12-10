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

import { create } from "@bufbuild/protobuf";
import { TenantIdSchema, type TenantId } from "@spine-event-engine/proto";
import type { BlackBoxScope } from "@spine-event-engine/testing";
import { RegisterTenantSchema } from "@access-desk/tenants-model/generated/accessdesk/tenants/commands_pb.js";

import { tenantsModule } from "../../given/tenants-context.js";

type TenantProvisioning = import("../../../dist/src/index.js").TenantProvisioning;

/** The organization whose tenant the tests register, unless they name another. */
export const organizationId = "initech";

/** A stand-in for the provisioning of the tenants. */
export interface StandInProvisioning extends TenantProvisioning {
  /** The organizations whose tenants were provisioned, as many times as they were. */
  readonly provisioned: readonly string[];
  /** Creates the missing database of an organization. */
  createDatabase(organization: string): void;
}

/**
 * Stands in for the provisioning of the tenants.
 *
 * Every organization has a database, unless the test leaves it without one.
 */
export function givenTenantProvisioning(...withoutDatabase: string[]): StandInProvisioning {
  const missing = new Set(withoutDatabase);
  const provisioned: string[] = [];
  return {
    provisioned,
    createDatabase: (organization) => {
      missing.delete(organization);
    },
    provision: (tenant: TenantId) => {
      const organization = tenant.kind.case === "value" ? tenant.kind.value : "";
      if (missing.has(organization)) {
        const { TenantDatabaseMissingError } = tenantsModule();
        return Promise.reject(new TenantDatabaseMissingError(tenant));
      }
      provisioned.push(organization);
      return Promise.resolve();
    },
  };
}

/** Names the tenant of an organization the way the framework does. */
export function frameworkTenant(organization: string = organizationId): TenantId {
  return create(TenantIdSchema, { kind: { case: "value", value: organization } });
}

/** Posts `RegisterTenant` for the tenant of an organization. */
export function registerTenant(scope: BlackBoxScope, organization: string = organizationId) {
  return scope.post(
    RegisterTenantSchema,
    create(RegisterTenantSchema, { id: { organization: { value: organization } } }),
  );
}
