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
import type { Any } from "@bufbuild/protobuf/wkt";
import {
  OrganizationSourceReadingError,
  type GoogleWorkspaceClient,
} from "@access-desk/resources-server";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  GoogleWorkspaceSchema,
  type GoogleWorkspace,
} from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";
import { PrepareOrganizationImportSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import {
  OrganizationImportPreparationFailedSchema,
  OrganizationImportPreparedSchema,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import type { OrganizationSourceReadingFailure } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { givenConnection } from "./client.js";
import { closeAfterTest } from "./closing.js";
import { givenServer } from "./hosted.js";

/** The Workspace of the tests: one user, and nothing else. */
export const WORKSPACE = create(GoogleWorkspaceSchema, {
  user: [
    {
      emailAddress: { value: "noah@acme.example" },
      suspended: false,
      archived: false,
      superAdmin: true,
    },
  ],
});

/** Starts the application over a Google that answers each reading in turn. */
export async function givenReadingApplication(
  ...answers: (GoogleWorkspace | OrganizationSourceReadingFailure)[]
) {
  const readWith: string[] = [];
  const google: GoogleWorkspaceClient = {
    read: (accessToken) => {
      readWith.push(accessToken);
      const answer = answers.shift();
      if (answer === undefined) {
        return Promise.reject(new Error("The test gave no more readings."));
      }
      return typeof answer === "number"
        ? Promise.reject(new OrganizationSourceReadingError(answer))
        : Promise.resolve(answer);
    },
  };
  const hosted = await givenServer(undefined, google);
  closeAfterTest(() => hosted.stop());
  const connection = await givenConnection(() => hosted.url);
  return { connection, readWith };
}

/**
 * Has an organization administrator prepare the import of Acme with the access
 * to its Google Workspace, and waits for the import to be prepared or to fail.
 *
 * The import is prepared after the command, in reaction to the reading, so
 * the facts are watched by a subscription of their own, active before the
 * command is posted.
 */
export async function prepareFromGoogleWorkspace(
  { connection }: Awaited<ReturnType<typeof givenReadingApplication>>,
  accessToken: string,
): Promise<Any> {
  const acme = create(OrganizationIdSchema, { value: "acme" });
  const request = connection.in(acme).onBehalfOf("person-noah");
  const subscription = await request.createSubscription(
    [OrganizationImportPreparedSchema, OrganizationImportPreparationFailedSchema],
    { kind: "event" },
  );
  const outcome = Promise.withResolvers<Any>();
  void (async () => {
    for await (const delivery of subscription.updates) {
      if (delivery.kind === "update" && delivery.update.update.case === "eventUpdates") {
        const [event] = delivery.update.update.value.event;
        if (event?.message !== undefined) {
          outcome.resolve(event.message);
        }
      }
    }
  })().catch(() => {
    // The subscription ends with its updates.
  });
  try {
    await subscription.activate();
    const posted = await request.post(
      PrepareOrganizationImportSchema,
      create(PrepareOrganizationImportSchema, {
        id: acme,
        source: { kind: { case: "googleWorkspace", value: { accessToken } } },
        preparedBy: { uuid: "person-noah" },
      }),
    );
    if (posted.kind !== "ok") {
      throw new Error(`The application server did not take the preparation: ${posted.kind}.`);
    }
    return await outcome.promise;
  } finally {
    await subscription.cancel();
  }
}
