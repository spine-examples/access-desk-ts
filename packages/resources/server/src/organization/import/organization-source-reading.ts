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
import { Assign, AsyncCommandHandler, Throws } from "@spine-event-engine/server";
import type { OrganizationId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import type { ReadOrganizationSource } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import {
  OrganizationSourceReadSchema,
  type OrganizationSourceRead,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import { OrganizationSourceReadingFailed } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections.js";
import type { ImportedOrganization } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import {
  OrganizationSourceReadingError,
  type OrganizationSourceKind,
  type OrganizationSourceReader,
} from "./organization-source-reader.js";

/**
 * The reading of the outside system an organization is imported from.
 *
 * It reads the system with the reader of its kind, and waits for it apart
 * from the delivery of messages, so it holds up no shard.
 */
export class OrganizationSourceReading extends AsyncCommandHandler {
  /** The readers of the outside systems organizations are imported from, by the kind each reads. */
  readonly #readers: ReadonlyMap<OrganizationSourceKind, OrganizationSourceReader>;

  constructor(readers: readonly OrganizationSourceReader[]) {
    super();
    this.#readers = new Map(readers.map((reader) => [reader.kind, reader]));
  }

  /**
   * Reads the outside system the organization is imported from, with the
   * access granted there, for the organization's people and resources.
   *
   * A reading that fails at the outside system is rejected with
   * `OrganizationSourceReadingFailed`.
   */
  @Assign
  @Throws(OrganizationSourceReadingFailed)
  async readOrganizationSource(command: ReadOrganizationSource): Promise<OrganizationSourceRead> {
    const { id, preparedBy } = command;
    if (id === undefined) {
      throw new Error("`ReadOrganizationSource` came with no organization.");
    }
    let organization: ImportedOrganization;
    try {
      organization = await this.#read(command, id);
    } catch (error) {
      if (error instanceof OrganizationSourceReadingError) {
        throw OrganizationSourceReadingFailed.create({ id, reason: error.reason, preparedBy });
      }
      throw error;
    }
    return create(OrganizationSourceReadSchema, { id, organization, preparedBy });
  }

  /** Reads the organization from its outside system, with the reader of its kind. */
  #read(command: ReadOrganizationSource, id: OrganizationId): Promise<ImportedOrganization> {
    const kind = command.source?.kind;
    if (kind?.case === undefined) {
      throw new Error("`ReadOrganizationSource` came with no outside system.");
    }
    const reader = this.#readers.get(kind.case);
    if (reader === undefined) {
      throw new Error(`No reader of the outside system \`${kind.case}\` was given.`);
    }
    return reader.read(kind.value, id);
  }
}
