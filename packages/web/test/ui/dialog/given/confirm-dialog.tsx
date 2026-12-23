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

import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { ConfirmDialog } from "../../../../src/ui/dialog/confirm-dialog.js";

/** Asks a person whether they mean to cancel a request. */
export function askToCancel() {
  const keep = vi.fn();
  const act = vi.fn();
  const question = (open: boolean) => (
    <ConfirmDialog
      open={open}
      title="Cancel this request?"
      keep="Keep request"
      act="Cancel request"
      onKeep={keep}
      onAct={act}
    >
      No manager decides on it.
    </ConfirmDialog>
  );
  const page = render(question(true));
  return {
    keep,
    act,
    dialog: screen.getByRole<HTMLDialogElement>("dialog"),
    close: () => {
      page.rerender(question(false));
    },
  };
}
