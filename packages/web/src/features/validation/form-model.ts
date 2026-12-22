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

import type { Validator } from "./validators.js";

/** A field of a form, as the page of the form describes it. */
export interface FieldModel<Value, Values> {
  /** The value the form opens with. */
  readonly initial: Value;
  /** The rules the value keeps, in the order they are checked. */
  readonly validators: readonly Validator<Value, Values>[];
  /** Checks whether the form asks for the field now. A field without this check is always asked for. */
  readonly askedWhen?: (values: Values) => boolean;
  /** Whether the field shows its error at once, not only once the person changed it or went through it. */
  readonly checkedAtOnce?: boolean;
}

/** A form, as its page describes it: every field with its first value and its rules. */
export type FormModel<Values> = {
  readonly [Name in keyof Values]: FieldModel<Values[Name], Values>;
};

/** The error of each field that breaks one of its rules. */
export type FormErrors<Values> = { readonly [Name in keyof Values]?: string };

/** The forms as their pages describe them. */
export const FormModels = {
  /** Lists the names of the fields of a form. */
  names<Values extends object>(model: FormModel<Values>): readonly (keyof Values)[] {
    return Object.keys(model) as (keyof Values)[];
  },

  /** Lists the values a form opens with. */
  initialValues<Values extends object>(model: FormModel<Values>): Values {
    const values: Partial<Values> = {};
    for (const name of FormModels.names(model)) {
      values[name] = model[name].initial;
    }
    return values as Values;
  },

  /**
   * Finds the error of each field, the one its first broken rule names.
   *
   * A field the form does not ask for now has none.
   */
  errorsOf<Values extends object>(model: FormModel<Values>, values: Values): FormErrors<Values> {
    const errors: { [Name in keyof Values]?: string } = {};
    for (const name of FormModels.names(model)) {
      const error = errorOf(model[name], values[name], values);
      if (error !== undefined) {
        errors[name] = error;
      }
    }
    return errors;
  },
};

/** Finds the error of a field, or nothing once its value keeps every rule or the form does not ask for it. */
function errorOf<Value, Values>(
  field: FieldModel<Value, Values>,
  value: Value,
  values: Values,
): string | undefined {
  if (field.askedWhen?.(values) === false) {
    return undefined;
  }
  for (const validator of field.validators) {
    const error = validator(value, values);
    if (error !== undefined) {
      return error;
    }
  }
  return undefined;
}
