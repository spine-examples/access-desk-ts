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
import { Link } from "react-router";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Requests } from "../../domain/requests.js";
import { Notice } from "../../ui/status/notice.js";
import { Paths } from "../member/paths.js";
import type { SubmissionCourse } from "./use-submission.js";

/** The props of the notice of a request the server started to check. */
interface StartedSubmissionProps {
  /** The submission of the request. */
  readonly submission: SubmissionCourse;
  /** The words of the notice of a request that failed its checks. */
  readonly children: ReactNode;
}

/**
 * Shows why a request the server started failed its checks, or that it does not show in time.
 *
 * While the server still checks the request, the button that sent it spins
 * and this shows nothing. Once the request awaits a manager, the panel shows
 * the request in place of the form.
 */
export function StartedSubmission({
  submission,
  children,
}: StartedSubmissionProps): ReactElement | null {
  if (submission.overdue) {
    return (
      <Notice kind="waiting">
        Your request was sent, but it does not show here yet. Look for it in{" "}
        <Link to="/requests">My requests</Link> before sending it again.
      </Notice>
    );
  }
  return submission.sent?.status === AccessRequestStatus.SUBMISSION_FAILED ? (
    <Notice kind="error">{children}</Notice>
  ) : null;
}

/** The props of the notice of a pending request that stands in the way of a new one. */
interface BlockedSubmissionProps {
  /** The pending request, or nothing when the member's requests no longer list it as pending. */
  readonly blocking: AccessRequestView | undefined;
  /** The name of the resource. */
  readonly resource: string;
  /** Whether the new request asks for an extension of a grant. */
  readonly extending?: boolean;
  /** Whether the notice stands in place of the button that opens the form, not after a sending. */
  readonly ahead?: boolean;
}

/** Shows that an earlier request awaits a manager, so a new one is not sent, with the way to it. */
export function BlockedSubmission({
  blocking,
  resource,
  extending = false,
  ahead = false,
}: BlockedSubmissionProps): ReactElement {
  const extension = extending && blocking !== undefined && Requests.isExtension(blocking);
  return (
    <Notice kind={ahead ? "warning" : "error"}>
      You already have {extension ? "an extension of this access" : `a request for ${resource}`}{" "}
      waiting for a manager.{" "}
      {blocking === undefined ? (
        <Link to="/requests">See it in My requests</Link>
      ) : (
        <Link to={Paths.request(blocking)}>Open it</Link>
      )}
    </Notice>
  );
}

/** Draws the words of the notice on a request whose sending ended uncertain, with the way to check it. */
export function UncertainSubmission(): ReactElement {
  return (
    <>
      The connection dropped. Check <Link to="/requests">My requests</Link> before sending it again.
    </>
  );
}
