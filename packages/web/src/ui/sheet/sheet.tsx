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

import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import { Button } from "../button/button.js";
import { Classes } from "../classes.js";
import { FloatingLayerContext } from "../floating/floating-layer-context.js";
import { Icon } from "../icon/icon.js";
import styles from "./sheet.module.css";

/** The property the style of a panel sets to `1` while the panel covers the whole screen. */
const COVERS = "--ad-sheet-covers";

/** The props of the panel beside a page. */
interface SheetProps {
  /** The title of the panel. */
  readonly title: string;
  /** The step the panel shows, when it leads through several. */
  readonly step?: string | undefined;
  /** Whether the panel slides in as it appears, read once, as it does. */
  readonly enters: boolean;
  /** Whether the panel slides out. */
  readonly leaving: boolean;
  /** Closes the panel. */
  readonly onClose: () => void;
  /** The actions at the foot of the panel. */
  readonly foot?: ReactNode;
  /** The notice of the last action, above the actions at the foot. */
  readonly notice?: ReactNode;
  /** The content of the panel. */
  readonly children: ReactNode;
}

/**
 * Draws the panel beside a page that shows one thing of it, or a form about it.
 *
 * The panel has its title, its content, and the actions at its foot. A form
 * inside it puts its own actions at the foot, so they stay in reach. The
 * panel takes the whole height of the workspace, its foot at the bottom of
 * it, and stays in view while the page beside it scrolls. Its content
 * scrolls between the title and the foot. A notice above the actions at the
 * foot tells how the last of them goes, so it shows without scrolling. A
 * panel that enters slides in as it appears, and a leaving one slides out.
 *
 * A panel that leads through several steps starts each at its top, and moves
 * the keyboard focus to the title when the button that led there is gone.
 *
 * In a workspace too narrow for the page and the panel side by side, the
 * panel covers the whole screen instead, and slides in over the page. While
 * it covers the screen, it is a modal dialog: the rest of the page takes no
 * clicks and no keyboard focus, the focus moves into the panel, and Escape
 * closes it. Hints and the windows of fields inside the panel are drawn into
 * it, so they stay live.
 *
 * Once the panel is gone, the keyboard focus it held returns to the element
 * that had it as the panel appeared.
 */
export function Sheet({
  title,
  step,
  enters,
  leaving,
  onClose,
  foot,
  notice,
  children,
}: SheetProps): ReactElement {
  const heading = useId();
  const titleLine = useStepFocus(step);
  const [panel, setPanel] = useState<HTMLDialogElement | null>(null);
  const [entering] = useState(enters);
  useSheetDialog(panel, onClose);
  return (
    <dialog
      ref={setPanel}
      aria-labelledby={heading}
      className={Classes.join(styles.sheet, entering && styles.enter, leaving && styles.leave)}
      onCancel={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <FloatingLayerContext value={panel}>
        <div className={styles.head}>
          <h2 ref={titleLine} id={heading} tabIndex={-1} className={styles.title}>
            {title}
          </h2>
          <Button look="round" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </Button>
        </div>
        <div key={step} className={styles.body}>
          {children}
        </div>
        {foot === undefined ? null : (
          <div className={styles.foot}>
            {notice === undefined ? null : <div className={styles.footNotice}>{notice}</div>}
            {foot}
          </div>
        )}
      </FloatingLayerContext>
    </dialog>
  );
}

/**
 * Moves the keyboard focus to the title of a panel as the panel goes on to another step.
 *
 * The button that led to the step goes with the step before it, and takes
 * the focus along. A focus the person holds elsewhere stays there.
 */
function useStepFocus(step: string | undefined): RefObject<HTMLHeadingElement | null> {
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) {
      return;
    }
    shown.current = step;
    if (document.activeElement === document.body) {
      title.current?.focus();
    }
  }, [step]);
  return title;
}

/**
 * Shows a panel beside the page, or as a modal dialog while its style makes it cover the screen.
 *
 * The panel follows its style each time the workspace around it changes
 * width, and only then, so moving the panel in and out of the page never
 * makes it switch again. A panel that closes without the page asking, as a
 * browser may close a modal dialog on Escape, closes for the page too. Once
 * the panel is gone, the keyboard focus it held returns to the element that
 * had it as the panel appeared.
 */
function useSheetDialog(panel: HTMLDialogElement | null, onClose: () => void): void {
  const closedAlone = useEffectEvent(() => {
    onClose();
  });
  useLayoutEffect(() => {
    if (panel === null) {
      return undefined;
    }
    const opener = document.activeElement;
    // The open attribute shows the panel in its place without moving the focus, unlike `show()`.
    panel.setAttribute("open", "");
    const fit = () => {
      const covers = getComputedStyle(panel).getPropertyValue(COVERS).trim() === "1";
      if (covers === panel.matches(":modal")) {
        return;
      }
      panel.close();
      if (covers) {
        panel.showModal();
      } else {
        panel.setAttribute("open", "");
      }
    };
    const closed = () => {
      if (!panel.open) {
        closedAlone();
      }
    };
    fit();
    const workspace = panel.parentElement ?? panel;
    let width = workspace.clientWidth;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (workspace.clientWidth === width) {
        return;
      }
      width = workspace.clientWidth;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    observer.observe(workspace);
    panel.addEventListener("close", closed);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      panel.removeEventListener("close", closed);
      const focused = panel.contains(document.activeElement);
      panel.close();
      if (focused && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, [panel]);
}
