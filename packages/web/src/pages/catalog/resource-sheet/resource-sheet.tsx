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

import { useId, type ReactElement } from "react";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestSubmissionStartedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import {
  AccessLevelNotOfferedSchema,
  RequestAlreadyPendingSchema,
  ResourceNotOpenForRequestsSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import type { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { AccessCommands } from "../../../api/commands/access-commands.js";
import type { Outcome } from "../../../api/commands/command.js";
import { Requests } from "../../../domain/requests.js";
import { useMyGrants, useMyRequests, useNow } from "../../../features/member/member-context.js";
import { SendingNotice } from "../../../features/submission/sending-notice.js";
import { SubmissionActions } from "../../../features/submission/submission-actions.js";
import {
  BlockedSubmission,
  FailedSubmission,
  UncertainSubmission,
} from "../../../features/submission/submission-notice.js";
import { useSubmission } from "../../../features/submission/use-submission.js";
import { useForm } from "../../../features/validation/use-form.js";
import { Sheet } from "../../../ui/sheet/sheet.js";
import { SheetIntro } from "../../../ui/sheet/sheet-section.js";
import { Notice } from "../../../ui/status/notice.js";
import { RequestAccessForm } from "./request-access-form.js";
import { RequestAccessModel } from "./request-access-model.js";
import { RequestSubmitted } from "./request-submitted.js";
import { ResourceDetails } from "./resource-details.js";

/** The props of the panel of a resource. */
interface ResourceSheetProps {
  /** The resource. */
  readonly item: ResourceCatalogItem;
  /** Whether the panel slides in as it appears. */
  readonly enters: boolean;
  /** Whether the panel slides out. */
  readonly leaving: boolean;
  /** Closes the panel. */
  readonly onClose: () => void;
}

/**
 * Shows a resource, and the form that requests access to it.
 *
 * The head names the step, Resource details or Request access, and the content of
 * both opens with the resource's name and description. The form opens from
 * the details, and Cancel returns to them with its values kept. A resource
 * closed for requests shows its details alone. The request is sent once, with
 * an identifier of its own. How the sending goes shows above the buttons, and
 * the form stays locked until the server answers. Once the request awaits a
 * manager's decision, the form gives way to what was submitted.
 */
export function ResourceSheet({
  item,
  enters,
  leaving,
  onClose,
}: ResourceSheetProps): ReactElement {
  const now = useNow();
  const grants = useMyGrants();
  const requests = useMyRequests();
  const held = grants.byResource.get(item.id?.uuid ?? "") ?? [];
  const asked = requests.byResource.get(item.id?.uuid ?? "") ?? [];
  const form = useForm(RequestAccessModel.of(item, now, held));
  const submission = useSubmission(
    { command: AccessCommands.submit, started: AccessRequestSubmissionStartedSchema },
    form,
  );
  const formId = useId();
  const { step } = submission;
  const offered = item.policy?.openForRequests === true;
  return (
    <Sheet
      step={step.kind}
      title={step.kind === "details" ? "Resource details" : "Request access"}
      enters={enters}
      leaving={leaving}
      onClose={onClose}
      notice={
        step.kind === "form" ? (
          <SendingNotice
            sending={submission.sending}
            uncertain={<UncertainSubmission />}
            ended={(outcome) => (
              <RequestAccessEnded
                outcome={outcome}
                status={submission.sent?.status}
                blocking={Requests.blocking(asked)}
                resource={item.name}
                level={form.values.level}
              />
            )}
          />
        ) : undefined
      }
      foot={
        step.kind === "details" && !offered ? undefined : (
          <SubmissionActions
            submission={submission}
            form={formId}
            opener="Request access"
            submittable={form.valid}
          />
        )
      }
    >
      <SheetIntro title={item.name} text={item.description} />
      {step.kind === "details" ? <ResourceDetails item={item} /> : null}
      {step.kind === "form" ? (
        <RequestAccessForm id={formId} item={item} form={form} submission={submission} />
      ) : null}
      {step.kind === "submitted" ? <RequestSubmitted request={step.request} /> : null}
    </Sheet>
  );
}

/** The props of the end of a request for access. */
interface RequestAccessEndedProps {
  /** The outcome the request ended with. */
  readonly outcome: Outcome<typeof AccessCommands.submit.outcomes>;
  /** The status of the request, or nothing until the member's requests list it. */
  readonly status: AccessRequestStatus | undefined;
  /** The pending request that stands in the way of this one, when there is one. */
  readonly blocking: AccessRequestView | undefined;
  /** The name of the resource. */
  readonly resource: string;
  /** The name of the access level asked for. */
  readonly level: string | undefined;
}

/** Shows the end of the request once the server answered, or nothing while it still checks it. */
function RequestAccessEnded({
  outcome,
  status,
  blocking,
  resource,
  level,
}: RequestAccessEndedProps): ReactElement | null {
  switch (outcome.$typeName) {
    case ResourceNotOpenForRequestsSchema.typeName:
      return <Notice kind="error">{resource} is now closed for requests.</Notice>;
    case AccessLevelNotOfferedSchema.typeName:
      return (
        <Notice kind="error">
          {resource} no longer offers {level ?? "this level"}.
        </Notice>
      );
    case RequestAlreadyPendingSchema.typeName:
      return <BlockedSubmission blocking={blocking} resource={resource} />;
    case AccessRequestSubmissionStartedSchema.typeName:
      return (
        <FailedSubmission status={status}>
          The request was not submitted: you already have this access for part of this time, or the
          period is too long.
        </FailedSubmission>
      );
  }
}
