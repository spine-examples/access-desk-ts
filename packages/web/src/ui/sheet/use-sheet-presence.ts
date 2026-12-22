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

import { useEffect, useState } from "react";

/** The time a closing panel takes to slide out, in milliseconds, as its style draws it. */
const LEAVING_MS = 240;

/** The thing a side panel shows, and the way the panel comes and goes. */
interface SheetPresence<T> {
  /** The thing to show, or nothing once the panel is gone. */
  readonly shown: T | undefined;
  /** Whether the panel is sliding out. */
  readonly leaving: boolean;
  /** Whether the panel slides in, because it appears with no panel before it. */
  readonly enters: boolean;
}

/**
 * Keeps the thing a panel shows for a moment after the page lets it go, so the panel can slide out.
 *
 * A thing that appears with no panel before it slides in. A thing that takes
 * the place of another, also of one still sliding out, does not.
 *
 * @param current the thing the page shows now, or nothing once the panel closes
 * @returns the thing to show, and the way the panel comes and goes
 */
export function useSheetPresence<T>(current: T | undefined): SheetPresence<T> {
  const [last, setLast] = useState(current);
  const [enters, setEnters] = useState(true);
  if (current !== undefined && current !== last) {
    setEnters(last === undefined);
    setLast(current);
  }
  useEffect(() => {
    if (current !== undefined) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setLast(undefined);
    }, LEAVING_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [current]);
  return {
    shown: current ?? last,
    leaving: current === undefined && last !== undefined,
    enters,
  };
}
