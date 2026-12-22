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
import { Notice } from "../../ui/status/notice.js";
import { StatusLine } from "../../ui/status/status-line.js";

/** The words in place of each list of the member: while it is read, and once the read failed. */
const WORDS = {
  catalog: {
    reading: "Reading the catalog…",
    failure: "The catalog could not be read. Reload the page to try again.",
  },
  requests: {
    reading: "Reading your requests…",
    failure: "The requests could not be read. Reload the page to try again.",
  },
  grants: {
    reading: "Reading your access…",
    failure: "Your access could not be read. Reload the page to try again.",
  },
} as const;

/** The props of the line in place of a list that is not read yet. */
interface UnreadListProps {
  /** The list. */
  readonly list: keyof typeof WORDS;
  /** Whether the read of the list failed. */
  readonly failed: boolean;
}

/** Shows that a list of the member is still read, or that it could not be read. */
export function UnreadList({ list, failed }: UnreadListProps): ReactElement {
  const { reading, failure } = WORDS[list];
  return failed ? <Notice kind="error">{failure}</Notice> : <StatusLine>{reading}</StatusLine>;
}
