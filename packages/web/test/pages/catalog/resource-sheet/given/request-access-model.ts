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

import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { FormModels } from "../../../../../src/features/validation/form-model.js";
import {
  RequestAccessModel,
  type RequestAccessValues,
} from "../../../../../src/pages/catalog/resource-sheet/request-access-model.js";
import { NOW } from "../../../../domain/given/now.js";
import { openResource } from "../../../../domain/given/resources.js";

/** The values the form opens with. */
export const OPENED = FormModels.initialValues(RequestAccessModel.of(openResource(), NOW, []));

/** Builds the values of a request that keeps every rule, changed as a test asks. */
export function filledWith(change: Partial<RequestAccessValues> = {}): RequestAccessValues {
  return { ...OPENED, justification: "Checks the invoices.", ...change };
}

/** Builds the values of a request for a set time. */
export function scheduled(start: string, end: string) {
  return filledWith({ when: "scheduled", start: new Date(start), end: new Date(end) });
}

/** Finds the errors of a form filled in by a member who holds some access to the resource. */
export function errorsOf(values: RequestAccessValues, held: readonly AccessGrantView[] = []) {
  return FormModels.errorsOf(RequestAccessModel.of(openResource(), NOW, held), values);
}
