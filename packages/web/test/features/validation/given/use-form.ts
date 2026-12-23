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

import { renderHook } from "@testing-library/react";
import type { FormModel } from "../../../../src/features/validation/form-model.js";
import { useForm } from "../../../../src/features/validation/use-form.js";
import { Validators } from "../../../../src/features/validation/validators.js";

/** The values of the form of a test. */
interface Values {
  readonly level: string;
  readonly justification: string;
}

/** The error of a blank justification, shown once the person went through it. */
export const GIVE_A_REASON = "Give a justification.";

/** The error of a blank access level, shown at once. */
export const PICK_LEVEL = "Pick an access level.";

/** A form that checks its level at once, and its justification once the person went through it. */
const MODEL: FormModel<Values> = {
  level: { initial: "", validators: [Validators.notBlank(PICK_LEVEL)], checkedAtOnce: true },
  justification: { initial: "", validators: [Validators.notBlank(GIVE_A_REASON)] },
};

/** Shows a person a form with nothing filled in. */
export function blankForm() {
  return renderHook(() => useForm(MODEL)).result;
}
