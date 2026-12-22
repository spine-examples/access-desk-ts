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

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Shows a dialog over the dimmed page while it is open, and closes it once it is not.
 *
 * @param open whether the dialog is open
 * @returns the reference to give to the dialog
 */
export function useModalDialog(open: boolean): RefObject<HTMLDialogElement | null> {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const shown = dialog.current;
    if (shown === null) {
      return;
    }
    if (open && !shown.open) {
      shown.showModal();
    } else if (!open && shown.open) {
      shown.close();
    }
  }, [open]);
  return dialog;
}
