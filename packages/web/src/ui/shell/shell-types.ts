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

import type { IconName } from "../icon/icon.js";

/** A page the menu leads to. */
export interface Destination {
  /** The path of the page. */
  readonly to: string;
  /** The name of the page in the menu. */
  readonly label: string;
  /** The picture beside the name. */
  readonly icon: IconName;
  /** The number of things on the page that wait for the person, when there are any. */
  readonly count?: number | undefined;
}

/** The account of the signed-in person, as the frame around the pages shows it. */
export interface Account {
  /** The person's name. */
  readonly name: string;
  /** The email address the person signs in with. */
  readonly email: string;
  /** The name of the organization the person works in. */
  readonly organization: string;
  /** The address of the picture of the account, when it has one. */
  readonly picture?: string | undefined;
}
