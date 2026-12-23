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

/** The pauses the mock of the Access Desk API makes, in milliseconds. */
export interface MockPace {
  /** The pause before the mock answers a request. */
  readonly answer: number;
  /** The pause before each step of the work a command starts. */
  readonly step: number;
  /** The pause before a manager approves a request once it is pending. */
  readonly decision: number;
}

/** The pauses of the mock of the Access Desk API. */
export const MockPace = {
  /** The pauses of the mock in the page, long enough to show the waiting states. */
  page: { answer: 200, step: 400, decision: 15_000 } satisfies MockPace,

  /**
   * Waits for a pause to pass.
   *
   * @param ms The pause, in milliseconds.
   * @returns The promise that settles once the pause passes.
   */
  wait(ms: number): Promise<void> {
    return ms <= 0
      ? Promise.resolve()
      : new Promise((resolve) => {
          setTimeout(resolve, ms);
        });
  },
};
