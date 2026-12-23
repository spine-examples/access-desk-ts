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

import type { Message, MessageShape } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { Code, ConnectError } from "@connectrpc/connect";
import { useSpineClient } from "@spine-event-engine/client-react";
import {
  event,
  SubscriptionActivationTimeoutError,
  type ObservationHandle,
} from "@spine-event-engine/client-web";
import { useEffect, useRef, useState } from "react";
import { Observations } from "../observations.js";
import type { CommandKind, Outcomes, Sending } from "./command.js";

/** The sending of a command, and how it ended. */
export interface CommandValue<Schema extends GenMessage<Message>, Ends extends Outcomes> {
  /** The stage the sending reached. */
  readonly sending: Sending<Ends>;
  /** Sends the command, unless one is on its way. */
  readonly send: (command: MessageShape<Schema>) => void;
}

/** The time the subscription to the outcomes may take to start. */
const ACTIVATION_MS = 5_000;

/** The time after which the page says the outcome is late. */
const FIRST_OUTCOME_MS = 10_000;

/** The message about a command that did not reach the server. */
const NOTHING_SENT = "Nothing was sent. Try again.";

/** The message about a command the server did not accept. */
const SERVER_ERROR = "Something went wrong on the server. Try again.";

/**
 * Sends a command of a kind when the person acts, and follows how it ends.
 *
 * 1. The subscription to the command's outcomes starts, then the command is
 *    sent once. An outcome that comes at once is not missed this way.
 * 2. The first outcome ends the sending. After ten seconds without one the
 *    sending is marked late, and it goes on waiting.
 * 3. A subscription that could not start in time sent nothing, and a command
 *    the gateway or the server does not accept changes nothing, so the sending
 *    fails.
 *
 * A failed connection, or a gap in the outcomes after a reconnect, leaves it
 * uncertain how the command ended. The page then asks the person to check
 * before sending it again. Leaving the page stops the sending.
 *
 * @param kind The command to send, and the outcomes it waits for.
 * @returns The stage of the sending, and the action that sends the command.
 */
export function useCommand<Schema extends GenMessage<Message>, Ends extends Outcomes>(
  kind: CommandKind<Schema, Ends>,
): CommandValue<Schema, Ends> {
  const request = useSpineClient();
  const [sending, setSending] = useState<Sending<Ends>>({ status: "idle" });
  /** Stops the last sending with its subscription, and is aborted once that sending is over. */
  const last = useRef<AbortController | undefined>(undefined);

  useEffect(
    () => () => {
      last.current?.abort();
    },
    [],
  );

  const send = (command: MessageShape<Schema>): void => {
    if (last.current?.signal.aborted === false) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    last.current = controller;
    setSending({ status: "sending", late: false });
    const end = (ended: Sending<Ends>): void => {
      if (!signal.aborted) {
        controller.abort();
        setSending(ended);
      }
    };
    const interrupt = (): void => {
      end({ status: "uncertain" });
    };
    request
      .postAndSubscribe(
        kind.schema,
        command,
        [
          event(...kind.outcomes).observe((outcome) => {
            end({ status: "ended", outcome });
          }),
        ],
        {
          abortOn: signal,
          activationTimeoutMs: ACTIVATION_MS,
          firstUpdateTimeoutMs: FIRST_OUTCOME_MS,
          onFirstUpdateTimeout: () => {
            if (!signal.aborted) {
              setSending({ status: "sending", late: true });
            }
          },
          onStreamingError: interrupt,
        },
      )
      .then(
        (result) => {
          if (result.kind === "refused") {
            end({ status: "failed", message: SERVER_ERROR });
            return;
          }
          // The client leaves the subscription of an accepted command to the page.
          Observations.cancelOnAbort(result.subscription, signal);
          void watchGaps(result.subscription, interrupt);
        },
        (error: unknown) => {
          end(
            didNotReachServer(error)
              ? { status: "failed", message: NOTHING_SENT }
              : { status: "uncertain" },
          );
        },
      );
  };

  return { sending, send };
}

/**
 * Checks whether an error shows that a command did not reach the server.
 *
 * It did not when the subscription to its outcomes did not start in time, or
 * when the gateway refused the person.
 */
function didNotReachServer(error: unknown): boolean {
  return (
    error instanceof SubscriptionActivationTimeoutError ||
    (error instanceof ConnectError &&
      (error.code === Code.Unauthenticated || error.code === Code.PermissionDenied))
  );
}

/** Watches the subscription for a gap, after which the outcome may never come. */
async function watchGaps(subscription: ObservationHandle, onGap: () => void): Promise<void> {
  for await (const { state } of subscription.lifecycle) {
    if (state === "gapPossible") {
      onGap();
      return;
    }
  }
}
