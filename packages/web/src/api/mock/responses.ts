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
import { EmptySchema } from "@bufbuild/protobuf/wkt";
import {
  ResponseSchema,
  StatusSchema,
  type Response,
  type Status,
} from "@spine-event-engine/proto";

/** The answers of the mock of the Access Desk API that report how a request went. */
export const MockResponses = {
  /** Builds the status of a request that went well. */
  okStatus(): Status {
    return create(StatusSchema, { status: { case: "ok", value: create(EmptySchema) } });
  },

  /** Builds the response to a request that went well. */
  ok(): Response {
    return create(ResponseSchema, { status: MockResponses.okStatus() });
  },
};
