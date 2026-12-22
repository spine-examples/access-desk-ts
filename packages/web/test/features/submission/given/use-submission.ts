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
import type { ClientRequest } from "@spine-event-engine/client-web";
import { QueryResponseSchema } from "@spine-event-engine/proto/client";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { SubmitAccessRequest } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import { AccessRequestSubmissionStartedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import { AccessRequestIdSchema } from "@access-desk/resources-model/generated/accessdesk/resources/identifiers_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { AccessCommands } from "../../../../src/api/commands/access-commands.js";
import type { MockPace } from "../../../../src/api/mock/pace.js";
import {
  useCatalog,
  useMyGrants,
  useMyRequests,
} from "../../../../src/features/member/member-context.js";
import { useSubmission } from "../../../../src/features/submission/use-submission.js";
import { useForm } from "../../../../src/features/validation/use-form.js";
import { Validators } from "../../../../src/features/validation/validators.js";
import {
  DESIGN_LIBRARY,
  closeVisits,
  submission,
  visitMock,
} from "../../../api/mock/given/mock-api.js";
import { ScriptedServer, settle } from "../../../given/scripted-server.js";
import { asJohnDoe } from "../../member/given/member.js";

/** The pauses that let a panel show that the server still checks a request. */
const SLOW_CHECKS: MockPace = { answer: 0, step: 50, decision: 3_600_000 };

/** A form that asks for a justification alone. */
const JUSTIFICATION = {
  justification: { initial: "", validators: [Validators.notBlank("Give a justification.")] },
};

/** Shows John Doe a panel that submits a request for a resource through a client. */
function panelThrough(request: ClientRequest, resource: string, level: string) {
  const course: string[] = [];
  let listed = false;
  const panel = renderHook(
    () => {
      const form = useForm(JUSTIFICATION);
      const submission = useSubmission(
        { command: AccessCommands.submit, started: AccessRequestSubmissionStartedSchema },
        form,
      );
      const now = `${submission.step.kind}${submission.busy ? ", busy" : ""}`;
      if (course.at(-1) !== now) {
        course.push(now);
      }
      const lists = [useCatalog(), useMyRequests(), useMyGrants()];
      listed = lists.every((list) => list.items !== undefined);
      return { ...submission, justification: form.fields.justification };
    },
    { wrapper: asJohnDoe(request) },
  );
  return {
    panel,
    /** Waits until the lists of John Doe are read. */
    untilListed: () =>
      waitFor(() => {
        expect(listed).toBe(true);
      }),
    /** The steps the panel went through, and whether it was busy at each. */
    course,
    open: () =>
      settle(() => {
        panel.result.current.openForm();
      }),
    answer: (justification: string) =>
      settle(() => {
        panel.result.current.justification.change(justification);
      }),
    submit: () =>
      settle(() => {
        panel.result.current.send((id) => {
          const command = submission(resource, level, 1, 1);
          command.id = create(AccessRequestIdSchema, { uuid: id });
          return command;
        });
      }),
  };
}

/** Shows John Doe a panel over the mock of the Access Desk API, once the lists are read. */
async function panelAtMock(resource: string, level: string, pace?: MockPace) {
  const shown = panelThrough(visitMock(pace).request, resource, level);
  await shown.untilListed();
  return shown;
}

/** Shows John Doe a panel that requests access they do not hold yet. */
export function panelOfNewAccess() {
  return panelAtMock(DESIGN_LIBRARY, "Viewer", SLOW_CHECKS);
}

/** Shows John Doe a panel, and a server that answers it as a test tells it to. */
export async function panelOnServer() {
  const server = new ScriptedServer();
  const shown = panelThrough(server.request, DESIGN_LIBRARY, "Viewer");
  await settle();
  return { server, ...shown };
}

/** Starts the submission a panel sent to a server, and fails the server's check of the request. */
export async function failCheck(server: ScriptedServer) {
  await settle(() => server.subscriptions[0]?.reach("connected"));
  await settle(() => {
    for (const read of server.reads) {
      read.resolve(create(QueryResponseSchema));
    }
  });
  const posting = server.postings[0];
  const { id } = posting?.command as SubmitAccessRequest;
  await settle(() => posting?.accept());
  await settle(() => posting?.end(create(AccessRequestSubmissionStartedSchema, { id })));
  const failed = create(AccessRequestViewSchema, {
    id,
    status: AccessRequestStatus.SUBMISSION_FAILED,
  });
  await settle(() => server.subscriptions[0]?.bring(AccessRequestViewSchema, failed));
}

/** Takes the panels away, and then closes the mocks they talked to. */
export async function leavePanels() {
  cleanup();
  await closeVisits();
}

/** Waits until a panel shows a step. */
export async function waitForStep(
  panel: ReturnType<typeof panelThrough>["panel"],
  step: "details" | "form" | "submitted",
) {
  await waitFor(() => {
    expect(panel.result.current.step.kind).toBe(step);
  });
}
