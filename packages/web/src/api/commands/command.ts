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

/** The events and rejections a command causes itself, at least one. */
export type Outcomes = readonly [GenMessage<Message>, ...GenMessage<Message>[]];

/** A command a page sends, and the outcomes it waits for. */
export interface CommandKind<Schema extends GenMessage<Message>, Ends extends Outcomes> {
  /** The kind of the command. */
  readonly schema: Schema;
  /** The events and rejections that tell how the command ended. */
  readonly outcomes: Ends;
}

/** The event or the rejection a command ended with. */
export type Outcome<Ends extends Outcomes> = MessageShape<Ends[number]>;

/**
 * The stage the sending of a command reached.
 *
 * `idle` waits for the person to act, and `sending` lasts until the outcome
 * comes. `ended` holds the outcome. `failed` changed nothing, so the person
 * may send the command again. After `uncertain`, nobody knows whether the
 * command had an outcome, so the person checks first.
 */
export type Sending<Ends extends Outcomes> =
  | { readonly status: "idle" }
  | { readonly status: "sending"; readonly late: boolean }
  | { readonly status: "ended"; readonly outcome: Outcome<Ends> }
  | { readonly status: "failed"; readonly message: string }
  | { readonly status: "uncertain" };
