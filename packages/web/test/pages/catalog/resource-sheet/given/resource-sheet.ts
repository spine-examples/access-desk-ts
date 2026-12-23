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
import { fireEvent, within } from "@testing-library/react";
import { AccessRequestViewSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import type { SubmitAccessRequest } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import { AccessRequestSubmissionStartedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import { RequestAlreadyPendingSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import { RESOURCE, openHolding, requestOf } from "../../../../app/given/records.js";
import { fillIn, panel, pressIn } from "../../../../app/given/workspace.js";
import { passListingTime } from "../../../../features/submission/given/use-submission.js";
import { settle } from "../../../../given/scripted-server.js";

/** Opens the form that requests access from the panel of a resource. */
export async function openForm() {
  await pressIn(await panel("Resource details"), "Request access");
  return panel("Request access");
}

/** Picks an access level in the form. */
export async function pickLevel(form: HTMLElement, level: string) {
  await settle(() => {
    fireEvent.click(within(form).getByRole("radio", { name: new RegExp(`^${level}`, "u") }));
  });
}

/** Finds the button that submits the form. */
export function submitButton(form: HTMLElement) {
  return within(form).getByRole<HTMLButtonElement>("button", { name: "Submit request" });
}

/** Submits a request for a resource the member asked for nothing yet, to a server that accepts it. */
export async function submitToServer() {
  const server = await openHolding(`/catalog?resource=${RESOURCE.id?.uuid ?? ""}`, {
    resources: [RESOURCE],
  });
  const form = await openForm();
  await pickLevel(form, "Read");
  await pressIn(form, "1 day");
  await fillIn(form, /Justification/u, "Look at the invoices.");
  await pressIn(form, "Submit request");
  const posting = server.postings[0];
  await settle(() => posting?.accept());
  return {
    form,
    /** Starts the submission of the request, and lets the time to list it pass. */
    startUnlisted: async () => {
      const { id } = posting?.command as SubmitAccessRequest;
      await settle(() => posting?.end(create(AccessRequestSubmissionStartedSchema, { id })));
      await passListingTime();
    },
    /** Rejects the request, as the member sent another one from elsewhere meanwhile. */
    reject: async () => {
      const { id } = posting?.command as SubmitAccessRequest;
      await settle(() =>
        server.subscriptions[0]?.bring(AccessRequestViewSchema, requestOf("Write")),
      );
      await settle(() => posting?.end(create(RequestAlreadyPendingSchema, { id })));
    },
  };
}
