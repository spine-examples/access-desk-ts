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

import type { DurationUnit } from "../../../../../src/domain/time.js";
import { FormModels } from "../../../../../src/features/validation/form-model.js";
import {
  ExtensionModel,
  type ExtensionValues,
} from "../../../../../src/pages/access/grant-sheet/extension-model.js";
import { grant } from "../../../../domain/given/grants.js";
import { openResource } from "../../../../domain/given/resources.js";

/** A grant of five days, on a resource that allows seven. */
export const FIVE_DAYS = grant("2026-12-10T10:00:00Z", "2026-12-15T10:00:00Z");

/** The form that extends the grant of five days. */
const MODEL = ExtensionModel.of(FIVE_DAYS, openResource());

/** The values the form opens with. */
export const OPENED = FormModels.initialValues(MODEL);

/** Builds the values of an extension by a length, with a justification. */
export function extensionBy(amount: string, unit: DurationUnit): ExtensionValues {
  return { duration: { amount, unit }, justification: "The audit runs longer." };
}

/** Finds the errors of the form that extends the grant of five days. */
export function errorsOf(values: ExtensionValues) {
  return FormModels.errorsOf(MODEL, values);
}
