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

import type { OrganizationId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  OrganizationSourceReadingFailure,
  type ImportedOrganization,
  type OrganizationSource,
} from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

/** A kind of outside system an organization is imported from. */
export type OrganizationSourceKind = NonNullable<OrganizationSource["kind"]["case"]>;

/**
 * A reader of one kind of outside system an organization is imported from.
 *
 * An organization administrator grants Access Desk an access at the system,
 * and the reader reads the system with it.
 */
export interface OrganizationSourceReader<
  Kind extends OrganizationSourceKind = OrganizationSourceKind,
> {
  /** The kind of outside system the reader reads. */
  readonly kind: Kind;

  /**
   * Reads the people and resources an organization has in the system, as the
   * import takes them.
   *
   * @param access The access the organization administrator granted at the
   *   system.
   * @param organization The ID of the organization being imported.
   * @returns The organization's people and resources.
   * @throws OrganizationSourceReadingError if the system could not be read.
   */
  read(
    access: Extract<OrganizationSource["kind"], { case: Kind }>["value"],
    organization: OrganizationId,
  ): Promise<ImportedOrganization>;
}

/** A failure to read the outside system an organization is imported from. */
export class OrganizationSourceReadingError extends Error {
  /** The reason the outside system could not be read. */
  readonly reason: OrganizationSourceReadingFailure;

  constructor(reason: OrganizationSourceReadingFailure) {
    super(
      `Reading the outside system of the organization failed: ${OrganizationSourceReadingFailure[reason]}.`,
    );
    this.name = "OrganizationSourceReadingError";
    this.reason = reason;
  }
}
