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

import { use, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Floating } from "../floating/floating.js";
import type { AnchorPlacement } from "../floating/use-anchor-position.js";
import { InsideLinkContext } from "./inside-link-context.js";
import styles from "./status.module.css";

/** The place of a hint: under the thing it explains, or above it near the bottom of the screen. */
const UNDER: AnchorPlacement = { side: "below" };

/** The props of a thing with a hint on it. */
interface WithHintProps {
  /** The hint, or nothing for a thing without one. */
  readonly hint?: string | undefined;
  /** The words a screen reader reads for a thing that is a picture. */
  readonly label?: string | undefined;
  /** The class names of the thing, in place of those that keep its own layout. */
  readonly className?: string | undefined;
  /** The thing itself. */
  readonly children: ReactNode;
}

/**
 * Draws a thing with a hint that shows while the pointer rests on it or it has the keyboard focus.
 *
 * The hint floats over the page, under the thing, or above it near the
 * bottom of the screen, so no part of the page that scrolls cuts it off. It
 * goes away once the page scrolls. A screen reader reads the hint as the
 * description of the thing, and nowhere else.
 *
 * A thing without a hint, or with an empty one, is drawn as it is, and the
 * keyboard passes it by. The keyboard also passes by a thing inside a link,
 * as the link takes the focus, so its hint shows for the pointer alone.
 */
export function WithHint({
  hint,
  label,
  className = styles.hinted,
  children,
}: WithHintProps): ReactElement {
  return hint === undefined || hint === "" ? (
    <span role={label === undefined ? undefined : "img"} aria-label={label} className={className}>
      {children}
    </span>
  ) : (
    <HintAnchor hint={hint} label={label} className={className}>
      {children}
    </HintAnchor>
  );
}

/** The props of a thing whose hint shows over the page. */
interface HintAnchorProps extends WithHintProps {
  /** The hint. */
  readonly hint: string;
}

/** Draws a thing, and its hint over the page while it is pointed at or focused. */
function HintAnchor({ hint, label, className, children }: HintAnchorProps): ReactElement {
  const id = useId();
  const insideLink = use(InsideLinkContext);
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const close = () => {
      setOpen(false);
    };
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);
  const show = () => {
    setOpen(true);
  };
  const hide = () => {
    setOpen(false);
  };
  return (
    <>
      <span
        ref={anchor}
        tabIndex={insideLink ? undefined : 0}
        role={label === undefined ? undefined : "img"}
        aria-label={label}
        aria-describedby={insideLink ? undefined : id}
        className={className}
        onPointerEnter={show}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        {children}
      </span>
      {insideLink ? null : (
        <span id={id} hidden>
          {hint}
        </span>
      )}
      {open ? (
        <Floating anchor={anchor} placement={UNDER} aria-hidden="true" className={styles.hint}>
          {hint}
        </Floating>
      ) : null}
    </>
  );
}
