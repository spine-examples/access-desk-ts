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

import type { FormModel } from "../../../../src/features/validation/form-model.js";
import { Validators } from "../../../../src/features/validation/validators.js";

/** The values of the form of a visit. */
interface Visit {
  readonly guest: string;
  readonly overnight: boolean;
  readonly arrival: number;
  readonly departure: number;
}

/** A form of a visit that asks for the departure only when the guest stays overnight. */
export const VISIT: FormModel<Visit> = {
  guest: {
    initial: "",
    validators: [
      Validators.notBlank("Give a name."),
      (guest) => (guest.length > 1 ? undefined : "Give a full name."),
    ],
  },
  overnight: { initial: false, validators: [] },
  arrival: { initial: 1, validators: [] },
  departure: {
    initial: 1,
    askedWhen: ({ overnight }) => overnight,
    validators: [
      (departure, { arrival }) => (departure > arrival ? undefined : "Leave after you arrive."),
    ],
  },
};
