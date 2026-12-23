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

import type { ReactElement, ReactNode } from "react";
import { Classes } from "../classes.js";
import { Icon, type IconName } from "../icon/icon.js";
import type { Tone } from "./tone.js";
import styles from "./status.module.css";

/** The kind of message a notice gives. */
type NoticeKind = "error" | "warning" | "success" | "waiting";

/** The styles and pictures of each kind of notice. */
const NOTICES: Readonly<Record<NoticeKind, { readonly tone: Tone; readonly icon: IconName }>> = {
  error: { tone: "danger", icon: "alert" },
  warning: { tone: "warning", icon: "alert" },
  success: { tone: "done", icon: "check" },
  waiting: { tone: "waiting", icon: "clock" },
};

/** The props of a message about how something went. */
interface NoticeProps {
  /** The kind of message. */
  readonly kind: NoticeKind;
  /** The message. */
  readonly children: ReactNode;
}

/**
 * Draws a message about how something went.
 *
 * An error interrupts a screen reader; the other kinds wait for a pause.
 */
export function Notice({ kind, children }: NoticeProps): ReactElement {
  const { tone, icon } = NOTICES[kind];
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={Classes.join(styles.notice, styles[tone])}
    >
      <Icon name={icon} size={18} />
      <span>{children}</span>
    </div>
  );
}
