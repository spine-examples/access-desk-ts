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

import type { ReactElement } from "react";
import styles from "./form.module.css";

/** The props of the mark of a required field or group. */
interface RequiredMarkProps {
  /** Whether a screen reader reads the mark as the word `required`. */
  readonly spoken?: boolean;
}

/**
 * Draws the red asterisk that marks a required field or group.
 *
 * A field's own control tells a screen reader it is required, so the mark
 * stays silent there; a group's name says it in words the screen reader
 * reads.
 */
export function RequiredMark({ spoken = false }: RequiredMarkProps): ReactElement {
  return (
    <>
      <span aria-hidden="true" className={styles.required}>
        *
      </span>
      {spoken ? <span className="visually-hidden"> required</span> : null}
    </>
  );
}
