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

import { useCallback } from "react";
import { useSearchParams } from "react-router";

/** The way a value of the address changes. */
interface SearchParamChange {
  /** Whether the change replaces the entry of the browser's history instead of adding one. */
  readonly replace?: boolean;
}

/**
 * Reads a value the page's address keeps, and changes it.
 *
 * The address keeps what the page shows, such as a filter or the record
 * picked, so the browser's back button and a shared link return to it. A
 * change the person may want to step back over adds an entry to the
 * browser's history; typing into a search replaces it. An empty value
 * leaves the address. The address changes at once, not in a transition, so
 * a field that shows the value keeps up with the typing. The page stays
 * where the person scrolled it.
 *
 * @param key the name of the value in the address
 * @returns the value, or an empty string while the address keeps none, and the function that changes it
 */
export function useSearchParam(
  key: string,
): readonly [string, (value: string, change?: SearchParamChange) => void] {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (value: string, change?: SearchParamChange) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value === "") {
            next.delete(key);
          } else {
            next.set(key, value);
          }
          return next;
        },
        { replace: change?.replace ?? false, flushSync: true, preventScrollReset: true },
      );
    },
    [key, setParams],
  );
  return [params.get(key) ?? "", set];
}
