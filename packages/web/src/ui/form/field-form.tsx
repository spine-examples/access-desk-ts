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

import type { ReactElement, ReactNode, SubmitEvent } from "react";
import { RequiredMark } from "./required-mark.js";
import styles from "./form.module.css";

/** The props of a form whose fields stand one under another. */
interface FieldFormProps {
  /** The ID of the form, for the buttons outside it that send it. */
  readonly id: string;
  /** Whether the fields are locked while the answers are on their way. */
  readonly locked?: boolean;
  /** Sends the form. */
  readonly onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  /** The fields. */
  readonly children: ReactNode;
}

/**
 * Draws a form whose fields stand one under another.
 *
 * The browser checks no field itself, as the page checks them by the model of
 * its form. A locked form keeps its fields from changing while its answers
 * are on their way.
 */
export function FieldForm({
  id,
  locked = false,
  onSubmit,
  children,
}: FieldFormProps): ReactElement {
  return (
    <form
      id={id}
      noValidate
      aria-busy={locked || undefined}
      className={styles.form}
      onSubmit={onSubmit}
    >
      <fieldset disabled={locked} className={styles.lock}>
        {children}
      </fieldset>
    </form>
  );
}

/** The props of fields that belong together. */
interface FieldStackProps {
  /** The fields. */
  readonly children: ReactNode;
}

/** Stacks fields that belong together closer than the rest of the form. */
export function FieldStack({ children }: FieldStackProps): ReactElement {
  return <div className={styles.stack}>{children}</div>;
}

/** The props of fields under one name. */
interface FieldGroupProps {
  /** The name of the group. */
  readonly legend: string;
  /** Whether the group is required. */
  readonly required?: boolean;
  /** The fields. */
  readonly children: ReactNode;
}

/** Draws fields that belong together under one name. */
export function FieldGroup({ legend, required = false, children }: FieldGroupProps): ReactElement {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>
        {legend}
        {required ? <RequiredMark spoken /> : null}
      </legend>
      {children}
    </fieldset>
  );
}
