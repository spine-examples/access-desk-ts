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
import { Link } from "react-router";

/** The props of the words about the things a search finds in another list. */
interface FoundElsewhereProps {
  /** The number of the things found. */
  readonly count: number;
  /** The name of one thing of the other list, such as `ended grant`. */
  readonly thing: string;
  /** The address of the page with the other list. */
  readonly page: string;
  /** The words typed into the search. */
  readonly find: string;
}

/**
 * Says how many things of another list the search finds, with a link to them there.
 *
 * The words go on after the sentence that nothing here matches. They are
 * left out when the search finds nothing there either.
 */
export function FoundElsewhere({
  count,
  thing,
  page,
  find,
}: FoundElsewhereProps): ReactElement | null {
  return count === 0 ? null : (
    <>
      <br />
      {`${String(count)} ${count === 1 ? `${thing} does.` : `${thing}s do.`}`}{" "}
      <Link to={`${page}?find=${encodeURIComponent(find)}`}>
        {count === 1 ? "Show it" : "Show them"}
      </Link>
    </>
  );
}
