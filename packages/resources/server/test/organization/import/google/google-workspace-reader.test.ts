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
import { describe, expect, it } from "vitest";
import { OrganizationIdSchema } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import { OrganizationSourceReadingFailure } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";

import { GoogleWorkspaceReader } from "../../../../src/organization/import/google/google-workspace-reader.js";
import { organizationId } from "../../../given/resources-context.js";
import {
  googleWorkspace,
  googleWorkspaceAccess,
  googleWorkspaceClientAnswering,
  translatedGoogleWorkspace,
} from "./given/google-workspace.js";

describe("GoogleWorkspaceReader should", () => {
  it("read the Workspace with the access granted at Google, and translate it into the people and resources to import", async () => {
    const readWith: string[] = [];
    const reader = new GoogleWorkspaceReader(
      googleWorkspaceClientAnswering(googleWorkspace(), readWith),
    );

    const organization = await reader.read(
      googleWorkspaceAccess("access-of-olena"),
      create(OrganizationIdSchema, { value: organizationId }),
    );

    expect(organization).toEqual(translatedGoogleWorkspace());
    expect(readWith).toEqual(["access-of-olena"]);
  });

  it("fail with the reason Google did not let the Workspace be read for", async () => {
    const reader = new GoogleWorkspaceReader(
      googleWorkspaceClientAnswering(OrganizationSourceReadingFailure.AUTHORIZATION_ENDED, []),
    );

    await expect(
      reader.read(
        googleWorkspaceAccess("access-of-olena"),
        create(OrganizationIdSchema, { value: organizationId }),
      ),
    ).rejects.toMatchObject({ reason: OrganizationSourceReadingFailure.AUTHORIZATION_ENDED });
  });
});
