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

import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { showing } from "./given/sheet-presence.js";

describe("useSheetPresence should", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keep a thing the page let go until its panel slid out", () => {
    const { result, rerender } = showing("warehouse");

    rerender(undefined);
    expect(result.current).toMatchObject({ shown: "warehouse", leaving: true });

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current).toMatchObject({ shown: undefined, leaving: false });
  });

  it("slide in a thing that appears alone, but not one that takes the place of another", () => {
    const { result, rerender } = showing(undefined);

    rerender("warehouse");
    expect(result.current).toEqual({ shown: "warehouse", leaving: false, enters: true });

    rerender("library");
    expect(result.current).toEqual({ shown: "library", leaving: false, enters: false });
  });
});
