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

import { useLayoutEffect, useState, type RefObject } from "react";

/** The room between an element under or above its anchor and the anchor, in pixels. */
const GAP = 4;

/** The room between an element beside its anchor and the anchor, in pixels. */
const GAP_BESIDE = 8;

/** The least room between a floating element and the edges of the screen, in pixels. */
const MARGIN = 8;

/** The place of a floating element next to the thing it belongs to. */
export interface AnchorPlacement {
  /**
   * The side of the anchor the element stands at.
   *
   * `below` puts the element under the anchor, or above it where the screen
   * has no room below. `beside` puts it after the anchor, centred on it.
   */
  readonly side: "below" | "beside";
  /** The edge of the anchor an element under it lines up with. */
  readonly align?: "start" | "end";
  /** The narrowest an element under its anchor is, as wide as the anchor when that is wider. */
  readonly minWidth?: number;
}

/** The place of a floating element on the screen. */
interface AnchorPosition {
  /** The distance from the top of the screen to the top of the element. */
  readonly top: number;
  /** The distance from the left of the screen to the left of the element. */
  readonly left: number;
  /** The width of the element, if the placement sets the narrowest one. */
  readonly width?: number;
}

/**
 * Finds the place of a floating element next to its anchor.
 *
 * The element is measured, so it stays on the screen whatever its size. It
 * follows its anchor while the page scrolls, while the screen changes size,
 * and while the element itself changes size. Scrolling inside the element
 * leaves it in place.
 *
 * @param anchor the element the floating one belongs to
 * @param floating the floating element
 * @param placement the side of the anchor the element stands at
 * @returns the place of the element, or nothing before the element is measured
 */
export function useAnchorPosition(
  anchor: RefObject<HTMLElement | null>,
  floating: RefObject<HTMLElement | null>,
  { side, align = "start", minWidth }: AnchorPlacement,
): AnchorPosition | undefined {
  const [position, setPosition] = useState<AnchorPosition>();
  useLayoutEffect(() => {
    const element = floating.current;
    if (element === null) {
      return undefined;
    }
    const place = (event?: Event) => {
      const box = anchor.current?.getBoundingClientRect();
      if (box === undefined || (event?.target instanceof Node && element.contains(event.target))) {
        return;
      }
      const next = positionOf(box, element, side, align, minWidth);
      setPosition((last) => (last !== undefined && samePosition(last, next) ? last : next));
    };
    place();
    const observer = new ResizeObserver(() => {
      place();
    });
    observer.observe(element);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor, floating, side, align, minWidth]);
  return position;
}

/** Finds the place of a floating element of a size next to the box of its anchor. */
function positionOf(
  box: DOMRect,
  element: HTMLElement,
  side: AnchorPlacement["side"],
  align: NonNullable<AnchorPlacement["align"]>,
  minWidth: number | undefined,
): AnchorPosition {
  const height = element.offsetHeight;
  if (side === "beside") {
    return { top: box.top + box.height / 2 - height / 2, left: box.right + GAP_BESIDE };
  }
  const seen = window.visualViewport;
  const seenLeft = seen?.offsetLeft ?? 0;
  const seenWidth = seen?.width ?? window.innerWidth;
  const width =
    minWidth === undefined
      ? element.offsetWidth
      : Math.min(Math.max(minWidth, box.width), seenWidth - 2 * MARGIN);
  const roomBelow = window.innerHeight - box.bottom - GAP - MARGIN;
  const roomAbove = box.top - GAP - MARGIN;
  const above = height > roomBelow && height <= roomAbove;
  const wanted = align === "start" ? box.left : box.right - width;
  const top = above ? box.top - GAP - height : box.bottom + GAP;
  const left = Math.max(seenLeft + MARGIN, Math.min(wanted, seenLeft + seenWidth - width - MARGIN));
  return minWidth === undefined ? { top, left } : { top, left, width };
}

/** Checks whether two places of a floating element are the same. */
function samePosition(left: AnchorPosition, right: AnchorPosition): boolean {
  return left.top === right.top && left.left === right.left && left.width === right.width;
}
