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
import { Paths } from "../records/paths.js";

/** The props of the notice of a request that failed its checks. */
interface FailedSubmissionProps {
  /** The status of the request, or nothing until the member's requests list it. */
  readonly status: AccessRequestStatus | undefined;
  /** The words of the notice. */
  readonly children: ReactNode;
}

/**
 * Shows why a request the server started failed its checks.
 *
 * While the server still checks the request, the button that sent it spins
 * and this shows nothing. Once the request awaits a manager, the panel shows
 * the request in place of the form.
 */
export function FailedSubmission({ status, children }: FailedSubmissionProps): ReactElement | null {
  return status === AccessRequestStatus.SUBMISSION_FAILED ? (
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
}

/** Shows that an earlier request awaits a manager, so a new one was not sent, with the way to it. */
export function BlockedSubmission({
  blocking,
  resource,
  extending = false,
}: BlockedSubmissionProps): ReactElement {
  const extension = extending && blocking !== undefined && Requests.isExtension(blocking);
  return (
    <Notice kind="error">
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
