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

import { create } from "@bufbuild/protobuf";
import type { ReactElement, SubmitEvent } from "react";
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import { SubmitAccessExtensionRequestSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import type { AccessCommands } from "../../../api/commands/access-commands.js";
import { Durations, Moments } from "../../../domain/time.js";
import { useMember, useNow } from "../../../features/member/member-context.js";
import { QuickChoices } from "../../../features/submission/quick-choices.js";
import type { Submission } from "../../../features/submission/use-submission.js";
import type { Form } from "../../../features/validation/use-form.js";
import { DurationField } from "../../../ui/form/duration-field.js";
import { FieldForm, FieldStack } from "../../../ui/form/field-form.js";
import { FieldNote } from "../../../ui/form/field-frame.js";
import { TextAreaField } from "../../../ui/form/text-area-field.js";
import { ExtensionModel, type ExtensionValues } from "./extension-model.js";

/** The submission of an extension request for a grant. */
type ExtensionSubmission = Submission<
  typeof SubmitAccessExtensionRequestSchema,
  typeof AccessCommands.extend.outcomes
>;

/** The props of the form that requests the extension of a grant. */
interface ExtensionFormProps {
  /** The ID of the form, for the buttons at the foot of the panel that send it. */
  readonly id: string;
  /** The form. */
  readonly form: Form<ExtensionValues>;
  /** The grant to extend. */
  readonly grant: AccessGrantView;
  /** The seconds the grant may still grow by, or nothing when its resource sets no limit. */
  readonly room: number | undefined;
  /** The submission the form makes. */
  readonly submission: ExtensionSubmission;
}

/**
 * Draws the form that requests the extension of a grant: the time to add, and the justification.
 *
 * The note under the time names the end the grant gets once a manager
 * approves, or the most time the grant may still get. The form stays locked
 * while the request is on its way.
 */
export function ExtensionForm({
  id,
  form,
  grant,
  room,
  submission,
}: ExtensionFormProps): ReactElement {
  const { personId } = useMember();
  const now = useNow();
  const { duration, justification } = form.fields;
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const seconds = Durations.secondsOf(duration.value);
    if (!form.valid || seconds === undefined) {
      return;
    }
    submission.send((uuid) =>
      create(SubmitAccessExtensionRequestSchema, {
        id: { uuid },
        requester: personId,
        ...(grant.id === undefined ? {} : { grant: grant.id }),
        ...(grant.resource === undefined ? {} : { resource: grant.resource }),
        duration: { seconds: BigInt(seconds) },
        justification: justification.value.trim(),
      }),
    );
  };
  return (
    <FieldForm id={id} locked={submission.busy} onSubmit={submit}>
      <FieldStack>
        <DurationField
          label="Extend by"
          required
          units={Durations.units}
          value={duration.value}
          error={duration.error}
          quick={QuickChoices.additions(room)}
          onChange={duration.change}
        />
        <FieldNote>
          {noteOf(ExtensionModel.proposedEnd(duration.value, grant), room, now)}
        </FieldNote>
      </FieldStack>
      <TextAreaField
        label="Justification"
        required
        rows={3}
        value={justification.value}
        error={justification.error}
        onChange={(event) => {
          justification.change(event.target.value);
        }}
        onBlur={justification.touch}
      />
    </FieldForm>
  );
}

/** Says under the time to add the end the grant gets once a manager approves, or the most time it may still get. */
function noteOf(proposedEnd: Date | undefined, room: number | undefined, now: Date): string {
  if (proposedEnd !== undefined) {
    return `New end: ${Moments.format(proposedEnd, now)}, once a manager approves.`;
  }
  return room === undefined
    ? "The time to add to this access."
    : `Up to ${Durations.label(room)} more.`;
}
