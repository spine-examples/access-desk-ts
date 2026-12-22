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

import type { ReactElement } from "react";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { Button, ButtonLink } from "../../ui/button/button.js";
import { Paths } from "../records/paths.js";
import type { SubmissionCourse } from "./use-submission.js";

/** The props of the actions at the foot of a panel that submits a request for access. */
interface SubmissionActionsProps {
  /** The submission the actions move on. */
  readonly submission: SubmissionCourse;
  /** The ID of the form the submit button sends. */
  readonly form: string;
  /** The words of the button that opens the form. */
  readonly opener: string;
  /** Whether the form may be submitted. */
  readonly submittable: boolean;
}

/**
 * Draws the actions of the step a panel that submits a request shows.
 *
 * The details open the form. The form submits the request, or returns to
 * the details. A submitted request opens on My requests, or the panel starts
 * again from the details. Each step draws buttons of its own, so the button
 * that opens the form is never reused as the one that submits it.
 */
export function SubmissionActions({
  submission,
  form,
  opener,
  submittable,
}: SubmissionActionsProps): ReactElement {
  const { step } = submission;
  switch (step.kind) {
    case "details":
      return <DetailsActions opener={opener} onOpen={submission.openForm} />;
    case "form":
      return (
        <FormActions
          form={form}
          busy={submission.busy}
          submittable={submittable}
          onCancel={submission.closeForm}
        />
      );
    case "submitted":
      return <SubmittedActions request={step.request} onBack={submission.restart} />;
  }
}

/** The props of the action of the details. */
interface DetailsActionsProps {
  /** The words of the button that opens the form. */
  readonly opener: string;
  /** Opens the form. */
  readonly onOpen: () => void;
}

/** Draws the button that opens the form from the details. */
function DetailsActions({ opener, onOpen }: DetailsActionsProps): ReactElement {
  return (
    <Button look="filled" onClick={onOpen}>
      {opener}
    </Button>
  );
}

/** The props of the actions of the form. */
interface FormActionsProps {
  /** The ID of the form the submit button sends. */
  readonly form: string;
  /** Whether the request is on its way or still checked. */
  readonly busy: boolean;
  /** Whether the form may be submitted. */
  readonly submittable: boolean;
  /** Returns to the details, the values of the form kept. */
  readonly onCancel: () => void;
}

/** Draws the button that submits the form, spinning while the request is on its way, and the one that returns to the details. */
function FormActions({ form, busy, submittable, onCancel }: FormActionsProps): ReactElement {
  return (
    <>
      <Button look="filled" type="submit" form={form} busy={busy} disabled={!submittable}>
        {busy ? "Submitting…" : "Submit request"}
      </Button>
      <Button look="outlined" onClick={onCancel}>
        Cancel
      </Button>
    </>
  );
}

/** The props of the actions of a submitted request. */
interface SubmittedActionsProps {
  /** The request submitted. */
  readonly request: AccessRequestView;
  /** Forgets the request, and returns to the details. */
  readonly onBack: () => void;
}

/** Draws the link to the submitted request, and the button that returns to the details. */
function SubmittedActions({ request, onBack }: SubmittedActionsProps): ReactElement {
  return (
    <>
      <ButtonLink look="filled" to={Paths.request(request)}>
        Open request
      </ButtonLink>
      <Button look="outlined" onClick={onBack}>
        Back to details
      </Button>
    </>
  );
}
