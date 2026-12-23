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
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessExtensionRequestSubmissionStartedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import {
  RequestAlreadyPendingSchema,
  ResourceNotOpenForRequestsSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import { AccessCommands } from "../../../api/commands/access-commands.js";
import type { Outcome } from "../../../api/commands/command.js";
import { Grants } from "../../../domain/grants.js";
import { Requests } from "../../../domain/requests.js";
import { useCatalog, useMyRequests, useNow } from "../../../features/member/member-context.js";
import { RecordNames } from "../../../features/member/record-names.js";
import { SendingNotice } from "../../../features/submission/sending-notice.js";
import { SubmissionActions } from "../../../features/submission/submission-actions.js";
import {
  BlockedSubmission,
  StartedSubmission,
  UncertainSubmission,
} from "../../../features/submission/submission-notice.js";
import {
  useSubmission,
  type SubmissionCourse,
} from "../../../features/submission/use-submission.js";
import { useForm } from "../../../features/validation/use-form.js";
import { Sheet } from "../../../ui/sheet/sheet.js";
import { SheetIntro } from "../../../ui/sheet/sheet-section.js";
import { Notice } from "../../../ui/status/notice.js";
import { ExtensionForm } from "./extension-form.js";
import { ExtensionModel } from "./extension-model.js";
import { ExtensionSubmitted } from "./extension-submitted.js";
import { GrantDetails } from "./grant-details.js";

/** The props of the panel of a grant. */
interface GrantSheetProps {
  /** The grant. */
  readonly grant: AccessGrantView;
  /** Whether the panel slides in as it appears. */
  readonly enters: boolean;
  /** Whether the panel slides out. */
  readonly leaving: boolean;
  /** Closes the panel. */
  readonly onClose: () => void;
}

/**
 * Shows a grant, and the form that requests its extension.
 *
 * The head names the step, Access details or Request extension, and the
 * content of both opens with the resource's name and description. The form
 * opens from the details of an active grant that may last longer, while its
 * resource is open for requests and no earlier request stands in the way.
 * Cancel returns to the details with the values of the form kept. How the
 * sending goes shows above the buttons, and the form stays locked until the
 * server answers. Once the extension awaits a manager's decision, the form
 * gives way to what was submitted.
 */
export function GrantSheet({ grant, enters, leaving, onClose }: GrantSheetProps): ReactElement {
  const catalog = useCatalog();
  const requests = useMyRequests();
  const now = useNow();
  const item = catalog.byId.get(grant.resource?.uuid ?? "");
  const name = RecordNames.resourceName(catalog, grant);
  const active = Grants.stateOf(grant, now) === "active";
  const room = ExtensionModel.roomSeconds(grant, item);
  const asked = requests.byResource.get(grant.resource?.uuid ?? "") ?? [];
  const blocking = Requests.blocking(asked, grant);
  const form = useForm(ExtensionModel.of(grant, item));
  const submission = useSubmission(
    { command: AccessCommands.extend, started: AccessExtensionRequestSubmissionStartedSchema },
    form,
  );
  const formId = useId();
  const { step } = submission;
  const open = item?.policy?.openForRequests === true;
  const extendable = active && open && blocking === undefined && room !== 0;
  const endedMeanwhile = !active && submission.sending.status === "idle";
  return (
    <Sheet
      step={step.kind}
      title={step.kind === "details" ? "Access details" : "Request extension"}
      enters={enters}
      leaving={leaving}
      onClose={onClose}
      notice={
        step.kind !== "form" ? undefined : endedMeanwhile ? (
          <Notice kind="error">This access has ended, so it can no longer be extended.</Notice>
        ) : (
          <SendingNotice
            sending={submission.sending}
            uncertain={<UncertainSubmission />}
            ended={(outcome) => (
              <ExtensionEnded
                outcome={outcome}
                submission={submission}
                blocking={blocking}
                resource={name}
              />
            )}
          />
        )
      }
      foot={
        step.kind === "details" && !extendable ? undefined : (
          <SubmissionActions
            submission={submission}
            form={formId}
            opener="Request extension"
            submittable={form.valid && active}
          />
        )
      }
    >
      <SheetIntro title={name} text={item?.description} />
      {step.kind === "details" ? (
        <GrantDetails grant={grant} item={item} blocking={blocking} room={room} />
      ) : null}
      {step.kind === "form" ? (
        <ExtensionForm id={formId} form={form} grant={grant} room={room} submission={submission} />
      ) : null}
      {step.kind === "submitted" ? (
        <ExtensionSubmitted request={step.request} level={grant.accessLevel?.name ?? "Access"} />
      ) : null}
    </Sheet>
  );
}

/** The props of the end of an extension request. */
interface ExtensionEndedProps {
  /** The outcome the request ended with. */
  readonly outcome: Outcome<typeof AccessCommands.extend.outcomes>;
  /** The submission of the request. */
  readonly submission: SubmissionCourse;
  /** The pending request that stands in the way of this one, when there is one. */
  readonly blocking: AccessRequestView | undefined;
  /** The name of the resource. */
  readonly resource: string;
}

/** Shows the end of the extension request once the server answered, or nothing while it still checks it. */
function ExtensionEnded({
  outcome,
  submission,
  blocking,
  resource,
}: ExtensionEndedProps): ReactElement | null {
  switch (outcome.$typeName) {
    case AccessExtensionRequestSubmissionStartedSchema.typeName:
      return (
        <StartedSubmission submission={submission}>
          The extension was not submitted: this access has ended, or the added time overlaps other
          access or is too long.
        </StartedSubmission>
      );
    case ResourceNotOpenForRequestsSchema.typeName:
      return <Notice kind="error">{resource} is now closed for requests.</Notice>;
    case RequestAlreadyPendingSchema.typeName:
      return <BlockedSubmission extending blocking={blocking} resource={resource} />;
  }
}
