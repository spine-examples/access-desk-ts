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
import type { ReactElement } from "react";
import { Sheet } from "../../../../src/ui/sheet/sheet.js";

/** The props of the page of a test. */
interface PanelPageProps {
  /** The step of the panel, or nothing while it is closed. */
  readonly step: "details" | "form" | undefined;
  /** Closes the panel. */
  readonly onClose: () => void;
}

/** Draws a page with a button and, once a step is given, a panel beside it. */
function PanelPage({ step, onClose }: PanelPageProps): ReactElement {
  return (
    <main>
      <button type="button">Open</button>
      {step === undefined ? null : (
        <Sheet
          step={step}
          title={step === "details" ? "Resource details" : "Request access"}
          enters
          leaving={false}
          onClose={onClose}
          foot={
            <button key={step} type="button">
              {step === "details" ? "Request access" : "Submit request"}
            </button>
          }
        >
          <label>
            Justification <input />
          </label>
        </Sheet>
      )}
    </main>
  );
}

/** Shows a page, with the focus on its button, and opens the panel beside it. */
export function openPanel(onClose: () => void = () => undefined) {
  const page = render(<PanelPage step={undefined} onClose={onClose} />);
  const opener = screen.getByRole("button", { name: "Open" });
  opener.focus();
  const show = (step: PanelPageProps["step"]) => {
    page.rerender(<PanelPage step={step} onClose={onClose} />);
  };
  show("details");
  return { opener, show };
}

/** Makes the panels of a test cover the screen, as they do in a narrow workspace. */
export function narrowWorkspace() {
  const style = document.createElement("style");
  style.textContent = "dialog { --ad-sheet-covers: 1; }";
  document.head.append(style);
  return () => {
    style.remove();
  };
}
