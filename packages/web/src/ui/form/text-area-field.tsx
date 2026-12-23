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

import { useId, type ComponentProps, type ReactElement } from "react";
import { FieldFrame, type FieldWording } from "./field-frame.js";
import styles from "./form.module.css";

/** The props of a field of several lines. */
interface TextAreaFieldProps extends FieldWording, ComponentProps<"textarea"> {}

/** Draws a field of several lines. */
export function TextAreaField({ label, error, ...input }: TextAreaFieldProps): ReactElement {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} error={error} required={input.required}>
      <textarea
        id={id}
        className={styles.control}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : `${id}-error`}
        {...input}
      />
    </FieldFrame>
  );
}
