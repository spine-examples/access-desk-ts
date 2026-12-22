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

import type { MessageShape } from "@bufbuild/protobuf";
import type { ReactElement, ReactNode } from "react";
import type { Outcomes, Sending } from "../../api/commands/command.js";
import { Notice } from "../../ui/status/notice.js";

/** The props of {@link SendingNotice}. */
interface SendingNoticeProps<Ends extends Outcomes> {
  /** The stage the sending of the command reached. */
  readonly sending: Sending<Ends>;
  /** The notice to show when it is uncertain how the command ended. */
  readonly uncertain: ReactNode;
  /** Shows how the command ended, by the outcome it ended with. */
  readonly ended: (outcome: MessageShape<Ends[number]>) => ReactElement | null;
}

/**
 * Shows what went wrong with the sending of a command, or that its outcome is late.
 *
 * The button that sent the command spins while it is on its way, so the
 * usual stages need no words. The form tells how the command ended, and
 * this tells the rest. A late outcome and a failed connection both warn
 * against sending it again too soon, as a repeat may do the same thing twice.
 * The notices are the same on every form.
 */
export function SendingNotice<Ends extends Outcomes>({
  sending,
  uncertain,
  ended,
}: SendingNoticeProps<Ends>): ReactElement | null {
  switch (sending.status) {
    case "idle":
      return null;
    case "sending":
      return sending.late ? (
        <Notice kind="waiting">This is taking longer than usual. Do not send it again yet.</Notice>
      ) : null;
    case "failed":
      return <Notice kind="error">{sending.message}</Notice>;
    case "uncertain":
      return <Notice kind="error">{uncertain}</Notice>;
    case "ended":
      return ended(sending.outcome);
  }
}
