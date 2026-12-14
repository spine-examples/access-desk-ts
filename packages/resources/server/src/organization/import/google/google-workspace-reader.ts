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
import type { GoogleWorkspaceAccess } from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";
import type { ImportedOrganization } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import type { OrganizationSourceReader } from "../organization-source-reader.js";
import type { GoogleWorkspaceClient } from "./google-workspace-client.js";
import { GoogleWorkspaceTranslation } from "./google-workspace-translation.js";

/**
 * The reader of an organization's Google Workspace, as the source of its import.
 *
 * It reads the Workspace with the access the organization administrator
 * granted at Google, and translates it at once into the people and resources
 * to import.
 */
export class GoogleWorkspaceReader implements OrganizationSourceReader {
  /** The kind of outside system the reader reads. */
  readonly kind = "googleWorkspace";

  /** The client of Google Workspace that reads the organization's data. */
  readonly #client: GoogleWorkspaceClient;

  constructor(client: GoogleWorkspaceClient) {
    this.#client = client;
  }

  /**
   * Reads the organization's Google Workspace, and translates it into the
   * people and resources to import.
   *
   * @param access The access the organization administrator granted at Google.
   * @param organization The ID of the organization being imported.
   * @returns The organization's people and resources.
   * @throws OrganizationSourceReadingError if Google did not let the Workspace be
   *   read.
   */
  async read(
    access: GoogleWorkspaceAccess,
    organization: OrganizationId,
  ): Promise<ImportedOrganization> {
    const workspace = await this.#client.read(access.accessToken);
    return GoogleWorkspaceTranslation.organization(workspace, organization);
  }
}
