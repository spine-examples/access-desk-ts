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

import type { ObservationHandle } from "@spine-event-engine/client-web";

/** The subscriptions of the pages to what happens on the server. */
export const Observations = {
  /**
   * Cancels a subscription once a signal is aborted, or at once if it already is.
   *
   * @param subscription The subscription to cancel.
   * @param signal The signal that ends the subscription.
   */
  cancelOnAbort(subscription: ObservationHandle, signal: AbortSignal): void {
    const cancel = (): void => {
      void subscription.cancel().catch(() => undefined);
    };
    if (signal.aborted) {
      cancel();
    } else {
      signal.addEventListener("abort", cancel, { once: true });
    }
  },
};
