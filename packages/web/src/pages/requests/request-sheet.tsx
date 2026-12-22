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
import { useState, type ReactElement } from "react";
import type { AccessRequestView } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/access_request_pb.js";
import { CancelAccessRequestSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/commands_pb.js";
import { AccessRequestCanceledSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import { AccessRequestStatus } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { AccessCommands } from "../../api/commands/access-commands.js";
import { useCommand } from "../../api/commands/use-command.js";
import { Grants } from "../../domain/grants.js";
import { Requests } from "../../domain/requests.js";
import { Timestamps } from "../../domain/time.js";
import { GrantStateBadge } from "../../features/grants/grant-state-badge.js";
import {
  useCatalog,
  useMyGrants,
  useNow,
  usePeople,
} from "../../features/member/member-context.js";
import { Paths } from "../../features/member/paths.js";
import { RecordNames } from "../../features/member/record-names.js";
import { RequestStatusBadge } from "../../features/requests/request-status-badge.js";
import { SendingNotice } from "../../features/submission/sending-notice.js";
import { Button } from "../../ui/button/button.js";
import { ConfirmDialog } from "../../ui/dialog/confirm-dialog.js";
import { DetailList } from "../../ui/list/detail-list.js";
import { List, ListItem } from "../../ui/list/list.js";
import { Sheet } from "../../ui/sheet/sheet.js";
import { SheetIntro, SheetSection } from "../../ui/sheet/sheet-section.js";
import { Notice } from "../../ui/status/notice.js";

/** The props of the panel of a request. */
interface RequestSheetProps {
  /** The request. */
  readonly request: AccessRequestView;
  /** Whether the panel slides in as it appears. */
  readonly enters: boolean;
  /** Whether the panel slides out. */
  readonly leaving: boolean;
  /** Closes the panel. */
  readonly onClose: () => void;
}

/**
 * Shows one request, where it stands and what it asks for, and cancels it while it is pending.
 *
 * A decided request names who decided it and when, without the reason a
 * manager gave, and an approved one links to the access it gave. The member
 * confirms the canceling in a dialog first. How it went shows at the foot,
 * also after the request stops being pending.
 */
export function RequestSheet({
  request,
  enters,
  leaving,
  onClose,
}: RequestSheetProps): ReactElement {
  const catalog = useCatalog();
  const grants = useMyGrants();
  const people = usePeople();
  const now = useNow();
  const cancel = useCommand(AccessCommands.cancel);
  const [asking, setAsking] = useState(false);
  const item = catalog.byId.get(request.resource?.uuid ?? "");
  const name = RecordNames.resourceName(catalog, request);
  const level = RecordNames.levelOf(request, grants) ?? "";
  const pending = request.status === AccessRequestStatus.PENDING;
  const canceling = cancel.sending.status === "sending";
  const granted = grants.byRequest.get(request.id?.uuid ?? "");
  const extension = Requests.isExtension(request);
  const decider = Requests.decidedBy(request, people);
  return (
    <Sheet
      title="Request details"
      enters={enters}
      leaving={leaving}
      onClose={onClose}
      notice={
        <SendingNotice
          sending={cancel.sending}
          uncertain="The connection dropped. Check the status of the request before canceling it again."
          ended={(outcome) => (
            <CancelEnded
              canceled={
                outcome.$typeName === AccessRequestCanceledSchema.typeName ||
                request.status === AccessRequestStatus.CANCELED
              }
            />
          )}
        />
      }
      foot={
        // Without a button the foot stays for the notice of how the canceling went.
        pending ? (
          <Button
            look="danger"
            busy={canceling}
            onClick={() => {
              setAsking(true);
            }}
          >
            {canceling ? "Canceling…" : "Cancel request"}
          </Button>
        ) : cancel.sending.status === "idle" ? undefined : null
      }
    >
      <SheetIntro title={name} text={item?.description} />
      <ConfirmDialog
        open={asking}
        title={extension ? "Cancel this extension request?" : "Cancel this request?"}
        keep="Keep request"
        act="Cancel request"
        onKeep={() => {
          setAsking(false);
        }}
        onAct={() => {
          setAsking(false);
          cancel.send(create(CancelAccessRequestSchema, { id: request.id }));
        }}
      >
        {extension ? (
          <>
            The request to extend your {level} access to <strong>{name}</strong> is withdrawn, and
            no manager decides on it. Your access ends as before.
          </>
        ) : (
          <>
            The request for {level} access to <strong>{name}</strong> is withdrawn, and no manager
            decides on it. To get this access later, request it again.
          </>
        )}
      </ConfirmDialog>
      <SheetSection title="Overview">
        <DetailList
          details={[
            { name: "Kind", value: extension ? "Extension" : undefined },
            { name: "Status", value: <RequestStatusBadge request={request} /> },
            { name: "Access level", value: level },
            { name: "Period", value: Requests.timeOf(request, now) },
            { name: "Submitted", value: Timestamps.format(request.whenSubmitted, now) },
            { name: "Canceled", value: Timestamps.format(request.whenCanceled, now) },
            { name: "Justification", value: request.snapshot?.justification ?? "" },
          ]}
        />
      </SheetSection>
      {decider === undefined ? null : (
        <SheetSection title="Decision">
          <DetailList
            details={[
              {
                name: "Verdict",
                value: request.status === AccessRequestStatus.DENIED ? "Denied" : "Approved",
              },
              { name: "Decided by", value: decider },
              { name: "When", value: Timestamps.format(request.whenDecided, now) },
            ]}
          />
        </SheetSection>
      )}
      {granted === undefined ? null : (
        <SheetSection title="Access">
          <List>
            <ListItem
              title={granted.accessLevel?.name ?? "Access"}
              detail={Grants.periodOf(granted, now)}
              aside={<GrantStateBadge grant={granted} />}
              to={Paths.grant(granted, now)}
            />
          </List>
        </SheetSection>
      )}
    </Sheet>
  );
}

/** The props of the end of the canceling of a request. */
interface CancelEndedProps {
  /** Whether the request is canceled, now or by an earlier canceling. */
  readonly canceled: boolean;
}

/** Shows that the request is canceled, or that a manager decided on it first. */
function CancelEnded({ canceled }: CancelEndedProps): ReactElement {
  return canceled ? (
    <Notice kind="success">The request is canceled.</Notice>
  ) : (
    <Notice kind="error">A manager has already decided on this request.</Notice>
  );
}
