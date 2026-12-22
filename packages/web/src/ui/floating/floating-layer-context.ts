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

import { createContext, use } from "react";

/**
 * The element that hints and the windows of fields are drawn into, so they float over the page.
 *
 * A side panel that covers the screen keeps the rest of the page inert, so
 * what floats over the panel is drawn inside it. Elsewhere it is the body of
 * the document.
 */
export const FloatingLayerContext = createContext<HTMLElement | null>(null);

/**
 * Finds the element to draw a hint or the window of a field into.
 *
 * @returns the side panel around the caller, or the body of the document outside a panel
 */
export function useFloatingLayer(): HTMLElement {
  return use(FloatingLayerContext) ?? document.body;
}
