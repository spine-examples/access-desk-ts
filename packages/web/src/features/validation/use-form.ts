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

import { useState } from "react";
import { FormModels, type FormModel } from "./form-model.js";

/** A field of a form while a person fills it in. */
export interface Field<Value> {
  /** The value of the field. */
  readonly value: Value;
  /** The error the field shows, or nothing while it shows none. */
  readonly error: string | undefined;
  /** Changes the value, and from then on the field shows its error. */
  readonly change: (value: Value) => void;
  /** Marks the field as one the person went through, so it shows its error. */
  readonly touch: () => void;
}

/** A form while a person fills it in. */
export interface Form<Values> {
  /** The fields, by name. */
  readonly fields: { readonly [Name in keyof Values]: Field<Values[Name]> };
  /** The values of the fields, by name. A change of a field makes them anew. */
  readonly values: Values;
  /** Whether every value keeps its rules. */
  readonly valid: boolean;
  /** Fills the form in anew, with no field marked. */
  readonly clear: () => void;
}

/**
 * Keeps the values of a form while a person fills it in, and checks them by its model.
 *
 * A field shows its error once the person changed it or went through it,
 * or at once if its model asks so.
 *
 * @param model every field of the form, with its first value and its rules
 * @returns the fields with their values and errors, and whether all of them are right
 */
export function useForm<Values extends object>(model: FormModel<Values>): Form<Values> {
  const [values, setValues] = useState(() => FormModels.initialValues(model));
  const [touched, setTouched] = useState<ReadonlySet<keyof Values>>(() => new Set());
  const errors = FormModels.errorsOf(model, values);
  const touch = (name: keyof Values) => {
    setTouched((current) => new Set(current).add(name));
  };
  const fieldOf = <Name extends keyof Values>(name: Name): Field<Values[Name]> => ({
    value: values[name],
    error: model[name].checkedAtOnce === true || touched.has(name) ? errors[name] : undefined,
    change: (value) => {
      setValues((current) => ({ ...current, [name]: value }));
      touch(name);
    },
    touch: () => {
      touch(name);
    },
  });
  const fields: { [Name in keyof Values]?: Field<Values[Name]> } = {};
  for (const name of FormModels.names(model)) {
    fields[name] = fieldOf(name);
  }
  return {
    fields: fields as Form<Values>["fields"],
    values,
    valid: Object.keys(errors).length === 0,
    clear: () => {
      setValues(FormModels.initialValues(model));
      setTouched(new Set());
    },
  };
}
