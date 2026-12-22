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

import {
  CancelAccessRequestSchema,
  SubmitAccessExtensionRequestSchema,
  SubmitAccessRequestSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import {
  AccessExtensionRequestSubmissionStartedSchema,
  AccessRequestCanceledSchema,
  AccessRequestSubmissionStartedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import {
  AccessLevelNotOfferedSchema,
  RequestAlreadyDecidedSchema,
  RequestAlreadyPendingSchema,
  ResourceNotOpenForRequestsSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import type { CommandKind } from "./command.js";

/** The outcomes of asking for access. */
const SUBMIT_OUTCOMES = [
  AccessRequestSubmissionStartedSchema,
  ResourceNotOpenForRequestsSchema,
  AccessLevelNotOfferedSchema,
  RequestAlreadyPendingSchema,
] as const;

/** The outcomes of an extension request for a grant. */
const EXTEND_OUTCOMES = [
  AccessExtensionRequestSubmissionStartedSchema,
  ResourceNotOpenForRequestsSchema,
  RequestAlreadyPendingSchema,
] as const;

/** The outcomes of canceling a request. */
const CANCEL_OUTCOMES = [AccessRequestCanceledSchema, RequestAlreadyDecidedSchema] as const;

/** The commands a member sends about access, each with the outcomes it waits for. */
export const AccessCommands: {
  readonly submit: CommandKind<typeof SubmitAccessRequestSchema, typeof SUBMIT_OUTCOMES>;
  readonly extend: CommandKind<typeof SubmitAccessExtensionRequestSchema, typeof EXTEND_OUTCOMES>;
  readonly cancel: CommandKind<typeof CancelAccessRequestSchema, typeof CANCEL_OUTCOMES>;
} = {
  submit: { schema: SubmitAccessRequestSchema, outcomes: SUBMIT_OUTCOMES },
  extend: { schema: SubmitAccessExtensionRequestSchema, outcomes: EXTEND_OUTCOMES },
  cancel: { schema: CancelAccessRequestSchema, outcomes: CANCEL_OUTCOMES },
};
