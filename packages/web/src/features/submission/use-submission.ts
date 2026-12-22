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
import { useState } from "react";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import type { CommandKind, Outcomes, Sending } from "../../api/commands/command.js";
import { useCommand } from "../../api/commands/use-command.js";
import { useMyRequests } from "../member/member-context.js";
import type { Form } from "../validation/use-form.js";

/**
 * The step a side panel that submits a request for access shows.
 *
 * `details` shows the thing the request is about, `form` the form that
 * submits the request, and `submitted` the request once it awaits a
 * manager's decision.
 */
export type SubmissionStep =
  | { readonly kind: "details" }
  | { readonly kind: "form" }
  | { readonly kind: "submitted"; readonly request: AccessRequestView };

/** The views of a panel that submits a request: the thing the request is about, or the form. */
type SubmissionView = "details" | "form";

/** The last request a panel sent. */
interface LastSending {
  /** The ID of the request. */
  readonly id: string;
  /** The values of the form the request was made with. */
  readonly values: object;
}

/** A kind of request for access, as it is submitted. */
export interface SubmissionKind<Schema extends GenMessage<Message>, Ends extends Outcomes> {
  /** The command that submits the request, and the outcomes it waits for. */
  readonly command: CommandKind<Schema, Ends>;
  /** The event that tells that the server started the submission and checks the request. */
  readonly started: GenMessage<Message>;
}

/** The way a side panel moves from the details to the form and on to what was submitted. */
export interface SubmissionCourse {
  /** The step the panel shows. */
  readonly step: SubmissionStep;
  /** Whether the request is on its way or still checked, so the form waits. */
  readonly busy: boolean;
  /** Opens the form, its values kept. */
  readonly openForm: () => void;
  /** Returns from the form to the details, its values kept. */
  readonly closeForm: () => void;
  /** Forgets the request, fills the form in anew, and returns to the details. */
  readonly restart: () => void;
}

/** The submission of a request for access. */
export interface Submission<
  Schema extends GenMessage<Message>,
  Ends extends Outcomes,
> extends SubmissionCourse {
  /** The stage the sending of the form as it stands reached. */
  readonly sending: Sending<Ends>;
  /** The request sent, once the member's requests list it. */
  readonly sent: AccessRequestView | undefined;
  /** Sends the command a function builds from the ID of the new request. */
  readonly send: (build: (id: string) => MessageShape<Schema>) => void;
}

/**
 * Submits a request for access from a side panel, and follows it until it awaits a manager.
 *
 * 1. The panel shows the details, and the form opens from them. Returning
 *    to the details keeps the values of the form.
 * 2. The request is sent once, with an ID of its own.
 * 3. Once the server started the submission, the form waits while the
 *    request is checked.
 * 4. A request that passed the checks awaits a manager's decision, and the
 *    form gives way to it.
 *
 * How a sending ended says nothing about a form changed since, so a change
 * of the form forgets it.
 *
 * @param kind the command that submits the request, and the outcome that starts the submission
 * @param form the form the request is made with
 * @returns the step of the panel, and the actions that move the submission on
 */
export function useSubmission<Schema extends GenMessage<Message>, Ends extends Outcomes>(
  kind: SubmissionKind<Schema, Ends>,
  form: Form<object>,
): Submission<Schema, Ends> {
  const command = useCommand(kind.command);
  const requests = useMyRequests();
  const [view, setView] = useState<SubmissionView>("details");
  const [last, setLast] = useState<LastSending>();
  const current = last?.values === form.values ? last : undefined;
  const sending: Sending<Ends> = current === undefined ? { status: "idle" } : command.sending;
  const sent = current === undefined ? undefined : requests.byId.get(current.id);
  const started = sending.status === "ended" && sending.outcome.$typeName === kind.started.typeName;
  const checking =
    started && (sent === undefined || sent.status === AccessRequestStatus.SUBMISSION_STARTED);
  const submitted =
    started && !checking && sent?.status !== AccessRequestStatus.SUBMISSION_FAILED
      ? sent
      : undefined;
  return {
    step: stepOf(view, submitted),
    busy: sending.status === "sending" || checking,
    sending,
    sent,
    send: (build) => {
      const id = crypto.randomUUID();
      setLast({ id, values: form.values });
      command.send(build(id));
    },
    openForm: () => {
      setView("form");
    },
    closeForm: () => {
      setView("details");
    },
    restart: () => {
      form.clear();
      setView("details");
    },
  };
}

/** Finds the step a panel shows: the details, the form, or the request once it awaits a manager. */
function stepOf(view: SubmissionView, submitted: AccessRequestView | undefined): SubmissionStep {
  if (view === "details") {
    return { kind: "details" };
  }
  return submitted === undefined ? { kind: "form" } : { kind: "submitted", request: submitted };
}
