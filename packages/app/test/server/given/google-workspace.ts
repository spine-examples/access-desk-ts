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
  GoogleWorkspaceReadingError,
  type GoogleWorkspaceClient,
} from "@access-desk/resources-server";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import {
  GoogleWorkspaceSchema,
  type GoogleWorkspace,
  type GoogleWorkspaceReadingFailure,
} from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";
import { PrepareOrganizationImportFromGoogleWorkspaceSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/commands_pb.js";
import { GoogleWorkspaceReadSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import { OrganizationReadingFromGoogleWorkspaceFailedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/rejections_pb.js";

import { givenConnection } from "./client.js";
import { closeAfterTest } from "./closing.js";
import { givenServer } from "./hosted.js";

// Imported from compiled output, like the contexts it reaches.
type ClientModule = typeof import("../../../dist/src/server/client.js");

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
  ...answers: (GoogleWorkspace | GoogleWorkspaceReadingFailure)[]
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
        ? Promise.reject(new GoogleWorkspaceReadingError(answer))
        : Promise.resolve(answer);
    },
  };
  const hosted = await givenServer(undefined, google);
  closeAfterTest(() => hosted.stop());
  const connection = await givenConnection(() => hosted.url);
  const client: ClientModule = await import("../../../dist/src/server/client.js");
  return { client, connection, readWith };
}

/**
 * Has an organization administrator prepare the import of Acme from its
 * Google Workspace, and waits for the first of what the import answers.
 */
export async function prepareFromGoogleWorkspace(
  { client, connection }: Awaited<ReturnType<typeof givenReadingApplication>>,
  accessToken: string,
): Promise<Any> {
  const acme = create(OrganizationIdSchema, { value: "acme" });
  let answer: (outcome: Any) => void = () => undefined;
  const answered = new Promise<Any>((resolve) => {
    answer = resolve;
  });
  const subscription = await client.ServerRequests.postAndSubscribe(
    connection.in(acme).onBehalfOf("person-noah"),
    PrepareOrganizationImportFromGoogleWorkspaceSchema,
    create(PrepareOrganizationImportFromGoogleWorkspaceSchema, {
      id: acme,
      preparedBy: { uuid: "person-noah" },
      accessToken,
    }),
    [GoogleWorkspaceReadSchema, OrganizationReadingFromGoogleWorkspaceFailedSchema],
    answer,
  );
  if (subscription === undefined) {
    throw new Error("The application server did not take the command.");
  }
  try {
    return await answered;
  } finally {
    await subscription.cancel();
  }
}
