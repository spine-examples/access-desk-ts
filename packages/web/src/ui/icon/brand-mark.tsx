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

/** The props of the mark of Access Desk. */
interface BrandMarkProps {
  /** The width and the height of the mark, in pixels. */
  readonly size: number;
}

/**
 * Draws the mark of Access Desk at a size.
 *
 * The mark is two shapes in the blues of the brand that reach toward each
 * other. It stands beside the name of the application, so screen readers
 * skip it.
 */
export function BrandMark({ size }: BrandMarkProps): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden="true" style={{ flex: "none" }}>
      <path
        style={{ fill: "var(--ad-primary)" }}
        d="M35 14H71C75 14 78 18 75 23L68 34Q66.5 36 64 36H50Q46 36 43 39L17 62C12 66 6 62 6 57V46C6 28 18 14 35 14Z"
      />
      <path
        style={{ fill: "var(--ad-accent)" }}
        d="M84 31C88 31 90 35 90 39V50C90 68 75 82 59 82H25C20 82 17 78 20 74L27 63Q29 59 33 59H47Q51 59 54 56L80 33Q82 31 84 31Z"
      />
    </svg>
  );
}
