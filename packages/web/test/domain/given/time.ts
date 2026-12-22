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

/** The moment the tests take for now: 11 December 2026, 15:40, in the time zone the tests run in. */
export const NOW = new Date(2026, 11, 11, 15, 40);

/** A moment twenty seconds after `NOW`. */
export const SOON_AFTER = new Date(2026, 11, 11, 15, 40, 20);

/** A moment ten seconds before `NOW`. */
export const JUST_BEFORE = new Date(2026, 11, 11, 15, 39, 50);

/** Finds the moment a number of minutes after `NOW`. */
export function minutesLater(minutes: number) {
  return new Date(NOW.getTime() + minutes * 60_000);
}
