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
import { SubmitAccessRequestSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import type { AccessCommands } from "../../../api/commands/access-commands.js";
import { Resources } from "../../../domain/resources.js";
import { Durations } from "../../../domain/time.js";
import { useMember, useNow } from "../../../features/member/member-context.js";
import { QuickChoices } from "../../../features/submission/quick-choices.js";
import type { Submission } from "../../../features/submission/use-submission.js";
import type { Form } from "../../../features/validation/use-form.js";
import { MomentField } from "../../../ui/form/date-time/moment-field.js";
import { ChoiceList, SegmentedButtons } from "../../../ui/form/choice-list.js";
import { DurationField } from "../../../ui/form/duration-field.js";
import { FieldForm, FieldGroup, FieldStack } from "../../../ui/form/field-form.js";
import { FieldNote } from "../../../ui/form/field-frame.js";
import { TextAreaField } from "../../../ui/form/text-area-field.js";
import { RequestAccessModel, type RequestAccessValues } from "./request-access-model.js";

/** The ways to ask for time. */
const WHEN = [
  { value: "approval", label: "Immediate" },
  { value: "scheduled", label: "Scheduled" },
] as const;

/** The submission of a request for access to a resource. */
type RequestSubmission = Submission<
  typeof SubmitAccessRequestSchema,
  typeof AccessCommands.submit.outcomes
>;

/** The props of the form that requests access to a resource. */
interface RequestAccessFormProps {
  /** The ID of the form, for the buttons at the foot of the panel that send it. */
  readonly id: string;
  /** The resource. */
  readonly item: ResourceCatalogItem;
  /** The form. */
  readonly form: Form<RequestAccessValues>;
  /** The submission the form makes. */
  readonly submission: RequestSubmission;
}

/**
 * Draws the form that requests access to a resource: the access level, the period, and the justification.
 *
 * The period lasts a length from a manager's approval, or runs between a
 * start and an end the member sets. The form stays locked while the request
 * is on its way.
 */
export function RequestAccessForm({
  id,
  item,
  form,
  submission,
}: RequestAccessFormProps): ReactElement {
  const { personId } = useMember();
  const now = useNow();
  const { level, when, duration, start, end, justification } = form.fields;
  const levels = Resources.levels(item);
  const longest = Resources.longest(item);
  const longestSeconds = Resources.longestSeconds(item);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const period = RequestAccessModel.periodOf(form.values);
    const accessLevel = levels.find((option) => option.name === level.value);
    if (!form.valid || period === undefined || accessLevel === undefined) {
      return;
    }
    submission.send((uuid) =>
      create(SubmitAccessRequestSchema, {
        id: { uuid },
        requester: personId,
        ...(item.id === undefined ? {} : { resource: item.id }),
        accessLevel,
        justification: justification.value.trim(),
        period,
      }),
    );
  };
  return (
    <FieldForm id={id} locked={submission.busy} onSubmit={submit}>
      <ChoiceList
        legend="Access level"
        required
        options={levels.map(({ name, description }) => ({
          value: name,
          label: name,
          note: description,
        }))}
        value={level.value}
        error={level.error}
        onChange={level.change}
      />
      <FieldGroup legend="Period" required>
        <FieldStack>
          <SegmentedButtons
            label="Period"
            options={WHEN}
            value={when.value}
            onChange={when.change}
          />
          {when.value === "approval" ? (
            <DurationField
              label="Duration"
              units={Durations.units}
              value={duration.value}
              error={duration.error}
              quick={QuickChoices.lengths(longestSeconds)}
              onChange={duration.change}
            />
          ) : (
            <>
              <MomentField
                label="Start"
                value={start.value}
                earliest={RequestAccessModel.earliestStart(now)}
                now={now}
                error={start.error}
                quick={QuickChoices.starts(now)}
                onChange={(moment) => {
                  start.change(moment);
                  end.change(RequestAccessModel.movedEnd(form.values, moment, item));
                }}
              />
              <MomentField
                label="End"
                value={end.value}
                earliest={RequestAccessModel.earliestEnd(start.value)}
                latest={RequestAccessModel.latestEnd(start.value, item)}
                now={now}
                error={end.error}
                quick={QuickChoices.ends(start.value, longestSeconds)}
                onChange={end.change}
              />
            </>
          )}
          <FieldNote>
            {when.value === "approval"
              ? `Up to ${longest}. The access starts when a manager approves.`
              : `Up to ${longest}. A late approval starts the access then, and it still ends at the set time.`}
          </FieldNote>
        </FieldStack>
      </FieldGroup>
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
