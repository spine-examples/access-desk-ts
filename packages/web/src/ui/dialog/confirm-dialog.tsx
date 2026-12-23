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

import { useId, type ReactElement, type ReactNode } from "react";
import { Button } from "../button/button.js";
import { useModalDialog } from "./use-modal-dialog.js";
import styles from "./confirm-dialog.module.css";

/** The props of the question a page asks before it does what cannot be undone. */
interface ConfirmDialogProps {
  /** Whether the dialog shows. */
  readonly open: boolean;
  /** The question. */
  readonly title: string;
  /** The words under the question about what the action does. */
  readonly children: ReactNode;
  /** The label of the button that keeps things as they are. */
  readonly keep: string;
  /** The label of the button that does the action. */
  readonly act: string;
  /** Does the action. */
  readonly onAct: () => void;
  /** Steps back from the action, keeping things as they are. */
  readonly onKeep: () => void;
}

/**
 * Draws a dialog over the dimmed page that asks a person whether they mean an action.
 *
 * The dialog shows while it is open. Its second button does the action, and
 * the first one, Escape, or a click beside the dialog step back from it.
 * Only stepping back keeps things as they are: the page closing the dialog
 * after the action does not. The first button holds the focus as the dialog
 * opens, so a hasty Enter keeps things as they are.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  keep,
  act,
  onAct,
  onKeep,
}: ConfirmDialogProps): ReactElement {
  const dialog = useModalDialog(open);
  const heading = useId();
  const text = useId();
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      aria-describedby={text}
      className={styles.dialog}
      onClose={(event) => {
        // The browser closes the dialog on Escape while the page still holds it open.
        if (event.target === event.currentTarget && open) {
          onKeep();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onKeep();
        }
      }}
    >
      <div className={styles.inner}>
        <h2 id={heading} className={styles.title}>
          {title}
        </h2>
        <div id={text} className={styles.text}>
          {children}
        </div>
        <div className={styles.actions}>
          <Button look="outlined" autoFocus onClick={onKeep}>
            {keep}
          </Button>
          <Button look="filled" onClick={onAct}>
            {act}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
