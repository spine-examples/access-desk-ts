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

import { create, type Message } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import type { Any } from "@bufbuild/protobuf/wkt";
import { AnyPacker } from "@spine-event-engine/core";
import type { Version } from "@spine-event-engine/proto";
import {
  AuditEntryIdSchema,
  type AuditEntryId,
} from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";

import { NameBasedUuids } from "../uuid/name-based-uuids.js";

/**
 * The namespace of the IDs: a version 4 UUID made once for the audit trail of
 * Access Desk.
 *
 * Changing it changes every ID.
 */
const NAMESPACE = "f5c35638-fa55-49cb-811c-96f501697888";

/**
 * Makes the IDs of the entries of an organization's audit trail.
 *
 * An entry's ID is a name-based UUID, version 5 of RFC 9562. It is computed
 * from what recorded the action, the version of it, and the type of the event
 * that records the action. So the same action always gets the same ID.
 */
export const AuditEntryIds = {
  /**
   * The ID of the entry for one action.
   *
   * @param producer What recorded the action.
   * @param version The version of what recorded the action.
   * @param eventType The type of the event that records the action.
   * @returns The ID.
   */
  of(producer: Any, version: Version, eventType: GenMessage<Message>): AuditEntryId {
    const name = [
      AnyPacker.typeName(producer),
      Buffer.from(producer.value).toString("hex"),
      version.number.toString(),
      eventType.typeName,
    ].join("\n");
    return create(AuditEntryIdSchema, { uuid: NameBasedUuids.of(NAMESPACE, name) });
  },
};
