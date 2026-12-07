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
import type { EmailAddress } from "@spine-event-engine/proto";
import { Projection, Subscribe } from "@spine-event-engine/server";
import type { OrganizationId } from "@access-desk/identity-model/generated/accessdesk/identity/identifiers_pb.js";
import type {
  OrganizationImportConfirmed,
  OrganizationImported,
  OrganizationImportPrepared,
  OrganizationMemberImported,
  OrganizationMemberNotImported,
  OrganizationResourceImported,
  OrganizationResourceNotImported,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/events_pb.js";
import { ImportItemStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import {
  OrganizationImportView_MemberSchema,
  OrganizationImportView_ResourceSchema,
  OrganizationImportViewSchema,
  type OrganizationImportView,
  type OrganizationImportView_Member,
  type OrganizationImportView_Resource,
} from "@access-desk/resources-model/generated/accessdesk/resources/organization/import/organization_import_pb.js";

/** The import of an organization, as its organization administrator follows it. */
export class OrganizationImportViewProjection extends Projection<
  OrganizationId,
  typeof OrganizationImportViewSchema
> {
  /** Shows what a prepared import is to import. */
  @Subscribe
  onOrganizationImportPrepared(event: OrganizationImportPrepared): void {
    this.update((draft) => {
      draft.organization = event.organization;
      draft.preparedBy = event.preparedBy;
      draft.whenPrepared = event.whenPrepared;
    });
  }

  /**
   * Lists every person and resource to import, each yet to be imported, and
   * every person with the resources they are to manage.
   */
  @Subscribe
  onOrganizationImportConfirmed(event: OrganizationImportConfirmed): void {
    this.update((draft) => {
      draft.confirmedBy = event.confirmedBy;
      draft.member = event.member.map(({ emailAddress }) => {
        const address = addressOf(emailAddress);
        const managedResource = event.resource
          .filter(({ manager }) => manager.some((each) => addressOf(each) === address))
          .flatMap(({ id }) => (id === undefined ? [] : [id]));
        return create(OrganizationImportView_MemberSchema, {
          emailAddress,
          status: ImportItemStatus.TO_IMPORT,
          managedResource,
        });
      });
      draft.resource = event.resource.map(({ id, name }) =>
        create(OrganizationImportView_ResourceSchema, {
          id,
          name,
          status: ImportItemStatus.TO_IMPORT,
        }),
      );
    });
  }

  /** Shows a person as imported. */
  @Subscribe
  onOrganizationMemberImported(event: OrganizationMemberImported): void {
    this.update((draft) => {
      const member = memberOf(draft, event.emailAddress);
      if (member !== undefined) {
        member.status = ImportItemStatus.IMPORTED;
      }
    });
  }

  /** Shows a person as not imported. */
  @Subscribe
  onOrganizationMemberNotImported(event: OrganizationMemberNotImported): void {
    this.update((draft) => {
      const member = memberOf(draft, event.emailAddress);
      if (member !== undefined) {
        member.status = ImportItemStatus.NOT_IMPORTED;
        member.reason = event.reason;
      }
    });
  }

  /** Shows a resource as imported. */
  @Subscribe
  onOrganizationResourceImported(event: OrganizationResourceImported): void {
    this.update((draft) => {
      const resource = resourceOf(draft, event.resource?.uuid);
      if (resource !== undefined) {
        resource.status = ImportItemStatus.IMPORTED;
      }
    });
  }

  /** Shows a resource as not imported. */
  @Subscribe
  onOrganizationResourceNotImported(event: OrganizationResourceNotImported): void {
    this.update((draft) => {
      const resource = resourceOf(draft, event.resource?.uuid);
      if (resource !== undefined) {
        resource.status = ImportItemStatus.NOT_IMPORTED;
        resource.reason = event.reason;
      }
    });
  }

  /** Shows the time the organization was imported. */
  @Subscribe
  onOrganizationImported(event: OrganizationImported): void {
    this.update((draft) => {
      draft.whenImported = event.whenImported;
    });
  }
}

/** Finds a person listed in the view by their email address, whatever its case. */
function memberOf(
  view: OrganizationImportView,
  emailAddress: EmailAddress | undefined,
): OrganizationImportView_Member | undefined {
  const address = addressOf(emailAddress);
  return view.member.find((member) => addressOf(member.emailAddress) === address);
}

/** Finds a resource listed in the view by its ID. */
function resourceOf(
  view: OrganizationImportView,
  uuid: string | undefined,
): OrganizationImportView_Resource | undefined {
  return uuid === undefined ? undefined : view.resource.find((each) => each.id?.uuid === uuid);
}

/** Normalizes an email address as the view compares it: trimmed, in lower case. */
function addressOf(email: EmailAddress | undefined): string {
  return (email?.value ?? "").trim().toLowerCase();
}
