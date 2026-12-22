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

import { useRef, type ComponentProps, type ReactElement, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useFloatingLayer } from "./floating-layer-context.js";
import { useAnchorPosition, type AnchorPlacement } from "./use-anchor-position.js";

/** The props of something that floats over the page, such as a hint or the calendar of a field. */
interface FloatingProps extends ComponentProps<"div"> {
  /** The thing it belongs to. */
  readonly anchor: RefObject<HTMLElement | null>;
  /** Its place next to that thing. */
  readonly placement: AnchorPlacement;
  /** The element it is drawn as. */
  readonly ref?: RefObject<HTMLDivElement | null>;
}

/**
 * Draws something that floats over the page next to the thing it belongs to.
 *
 * No part of the page that scrolls cuts it off. It stays on the screen, and
 * follows the thing it belongs to for as long as it is drawn.
 */
export function Floating({ anchor, placement, ref, ...rest }: FloatingProps): ReactElement {
  const own = useRef<HTMLDivElement>(null);
  const element = ref ?? own;
  const position = useAnchorPosition(anchor, element, placement);
  const layer = useFloatingLayer();
  return createPortal(<div ref={element} style={position} {...rest} />, layer);
}
