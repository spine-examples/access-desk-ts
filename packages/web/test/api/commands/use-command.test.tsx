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

import { Code } from "@connectrpc/connect";
import { afterEach, describe, expect, it } from "vitest";
import { AccessRequestCanceledSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/events_pb.js";
import { RequestAlreadyDecidedSchema } from "@access-desk/resources-model/generated/accessdesk/resources/access/request/rejections_pb.js";
import { settle } from "../../given/scripted-server.js";
import { closeVisits } from "../mock/given/mock-api.js";
import {
  canceling,
  cancelingAtMock,
  neverSubscribed,
  refusedByGateway,
  waitUntilEnded,
} from "./given/use-command.js";

describe("useCommand should", () => {
  afterEach(closeVisits);

  it("send a command, and end with its outcome", async () => {
    const page = cancelingAtMock();
    expect(page.result.current.sending).toEqual({ status: "idle" });

    await settle(page.cancel);
    await waitUntilEnded(page.result);

    expect(page.result.current.sending).toMatchObject({
      status: "ended",
      outcome: { $typeName: AccessRequestCanceledSchema.typeName },
    });
  });

  it("end with the rejection of a command sent again", async () => {
    const page = cancelingAtMock();
    await settle(page.cancel);
    await waitUntilEnded(page.result);

    await settle(page.cancel);
    await waitUntilEnded(page.result);

    expect(page.result.current.sending).toMatchObject({
      status: "ended",
      outcome: { $typeName: RequestAlreadyDecidedSchema.typeName },
    });
  });

  it("wait for the outcome of a command the server accepted, and send no other meanwhile", async () => {
    const { page, server } = canceling();

    await settle(page.cancel);
    await settle(page.cancel);
    await settle(() => server.postings[0]?.accept());
    await settle(page.cancel);

    expect(page.result.current.sending).toEqual({ status: "sending", late: false });
    expect(server.postings).toHaveLength(1);
  });

  it("tell that the server did not accept a command, and send it again", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);

    await settle(() => server.postings[0]?.refuse());
    expect(page.result.current.sending).toEqual({
      status: "failed",
      message: "Something went wrong on the server. Try again.",
    });

    await settle(page.cancel);
    expect(page.result.current.sending).toEqual({ status: "sending", late: false });
    expect(server.postings).toHaveLength(2);
  });

  it("mark a sending late, and go on waiting", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);
    await settle(() => server.postings[0]?.accept());

    await settle(() => server.postings[0]?.delay());

    expect(page.result.current.sending).toEqual({ status: "sending", late: true });
  });

  it("tell that nothing was sent once the outcomes could not be awaited", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);

    await settle(() => server.postings[0]?.answer.reject(neverSubscribed()));

    expect(page.result.current.sending).toEqual({
      status: "failed",
      message: "Nothing was sent. Try again.",
    });
  });

  it.each([Code.Unauthenticated, Code.PermissionDenied])(
    "tell that nothing was sent once the gateway refused the person with code %i",
    async (code) => {
      const { page, server } = canceling();
      await settle(page.cancel);

      await settle(() => server.postings[0]?.answer.reject(refusedByGateway(code)));

      expect(page.result.current.sending).toEqual({
        status: "failed",
        message: "Nothing was sent. Try again.",
      });
    },
  );

  it("leave it uncertain how a command ended once the connection fails", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);

    await settle(() => server.postings[0]?.answer.reject(new Error("The network is down.")));

    expect(page.result.current.sending).toEqual({ status: "uncertain" });
  });

  it("leave it uncertain how a command ended once its outcome may be lost", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);
    await settle(() => server.postings[0]?.accept());

    await settle(() => server.postings[0]?.subscription.reach("gapPossible"));

    expect(page.result.current.sending).toEqual({ status: "uncertain" });
    expect(server.postings[0]?.subscription.canceled).toBe(true);
  });

  it("leave it uncertain how a command ended once the connection to its outcome fails", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);
    await settle(() => server.postings[0]?.accept());

    await settle(() => server.postings[0]?.disconnect());

    expect(page.result.current.sending).toEqual({ status: "uncertain" });
    expect(server.postings[0]?.subscription.canceled).toBe(true);
  });

  it("change nothing after a sending is over", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);
    await settle(() => server.postings[0]?.refuse());
    const { sending } = page.result.current;

    await settle(() => {
      server.postings[0]?.delay();
      server.postings[0]?.disconnect();
    });

    expect(page.result.current.sending).toBe(sending);
  });

  it("stop a sending once the page leaves", async () => {
    const { page, server } = canceling();
    await settle(page.cancel);

    page.unmount();
    await settle(() => server.postings[0]?.accept());

    expect(server.postings[0]?.options.abortOn?.aborted).toBe(true);
    expect(server.postings[0]?.subscription.canceled).toBe(true);
  });
});
