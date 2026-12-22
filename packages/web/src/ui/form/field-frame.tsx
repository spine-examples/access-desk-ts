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

import type { ReactElement, ReactNode } from "react";
import { Classes } from "../classes.js";
import { RequiredMark } from "./required-mark.js";
import styles from "./form.module.css";

/** The words around a field: its name, and the error found in it. */
export interface FieldWording {
  /** The name of the field, on its outline. */
  readonly label: string;
  /** The error under the field. */
  readonly error?: string | undefined;
}

/** The props of the frame around the control of a field. */
interface FieldFrameProps extends FieldWording {
  /** The ID of the control of the field. */
  readonly id: string;
  /** Whether the field is outlined as wrong without an error of its own. */
  readonly wrong?: boolean;
  /** Whether the field is required. */
  readonly required?: boolean | undefined;
  /** The control of the field. */
  readonly children: ReactNode;
}

/**
 * Draws the outline, the name, and the error of a field around its control.
 *
 * A required field marks its name with a red asterisk. A field outlined as
 * wrong without an error of its own shares the error of the fields beside it.
 * The error carries the ID of the control followed by `-error`.
 */
export function FieldFrame({
  id,
  label,
  error,
  wrong = false,
  required = false,
  children,
}: FieldFrameProps): ReactElement {
  return (
    <div>
      <div className={Classes.join(styles.field, (wrong || error !== undefined) && styles.invalid)}>
        <label htmlFor={id} className={styles.label}>
          {label}
          {required ? <RequiredMark /> : null}
        </label>
        {children}
      </div>
      {error === undefined ? null : <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

/** The props of a line under a field or a group of fields. */
interface FieldNoteProps {
  /** The words of the line. */
  readonly children: ReactNode;
}

/** Draws a note under a field or a group of fields. */
export function FieldNote({ children }: FieldNoteProps): ReactElement {
  return <p className={styles.note}>{children}</p>;
}

/** The props of the error under a field or a group of fields. */
interface FieldErrorProps {
  /** The ID of the error, for the fields it describes. */
  readonly id?: string | undefined;
  /** The words of the error. */
  readonly children: ReactNode;
}

/** Draws the error of a field or a group of fields, under them. */
export function FieldError({ id, children }: FieldErrorProps): ReactElement {
  return (
    <p id={id} className={styles.error}>
      {children}
    </p>
  );
}
