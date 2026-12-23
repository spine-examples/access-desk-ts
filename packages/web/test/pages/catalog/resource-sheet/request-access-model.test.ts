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

import { describe, expect, it } from "vitest";
import { Moments } from "../../../../src/domain/time.js";
import { RequestAccessModel } from "../../../../src/pages/catalog/resource-sheet/request-access-model.js";
import { grant } from "../../../domain/given/grants.js";
import { NOW } from "../../../domain/given/now.js";
import { openResource } from "../../../domain/given/resources.js";
import { OPENED, errorsOf, filledWith, scheduled } from "./given/request-access-model.js";

describe("RequestAccessModel should", () => {
  it("open a form that asks for nothing but a justification", () => {
    expect(OPENED.level).toBe("Read");
    expect(errorsOf(OPENED)).toEqual({ justification: "Give a justification." });
  });

  it("open with the longest the resource allows when that is less than an hour", () => {
    const model = RequestAccessModel.of(openResource(30 * 60), NOW, []);

    expect(model.duration.initial).toEqual({ amount: "30", unit: "minutes" });
    expect(model.end.initial).toEqual(new Date("2026-12-11T16:30:00Z"));
  });

  it("let a set start begin at the next whole minute, and first offer the next half hour", () => {
    expect(RequestAccessModel.earliestStart(NOW)).toEqual(new Date("2026-12-11T15:41:00Z"));
    expect(RequestAccessModel.earliestStart(new Date("2026-12-11T16:00:00Z"))).toEqual(
      new Date("2026-12-11T16:01:00Z"),
    );
    expect(OPENED.start).toEqual(new Date("2026-12-11T16:00:00Z"));
    expect(OPENED.end).toEqual(new Date("2026-12-11T17:00:00Z"));
  });

  it("let a set end come a minute after the start at the earliest", () => {
    expect(RequestAccessModel.earliestEnd(OPENED.start)).toEqual(new Date("2026-12-11T16:01:00Z"));
  });

  it("let a set end come the longest the resource allows after the start at the latest", () => {
    expect(RequestAccessModel.latestEnd(OPENED.start, openResource())).toEqual(
      new Date("2026-12-18T16:00:00Z"),
    );
  });

  it("accept a set start to the minute, as 18:10", () => {
    expect(errorsOf(scheduled("2026-12-11T18:10:00Z", "2026-12-11T19:10:00Z"))).toEqual({});
  });

  it("find no error in a form that keeps every rule", () => {
    expect(errorsOf(filledWith())).toEqual({});
  });

  it("ask a length from the approval of a minute at least and the longest the resource allows at most", () => {
    for (const amount of ["0", ""]) {
      expect(errorsOf(filledWith({ duration: { amount, unit: "hours" } }))).toEqual({
        duration: "Give a minute at least.",
      });
    }
    expect(errorsOf(filledWith({ duration: { amount: "8", unit: "days" } }))).toEqual({
      duration: "Give 7 days at most, the longest this resource allows.",
    });
  });

  it("ask a set start in the future, and an end after it within the longest the resource allows", () => {
    expect(errorsOf(scheduled("2026-12-11T15:00:00Z", "2026-12-11T17:00:00Z"))).toEqual({
      start: "Pick a start in the future.",
    });
    expect(errorsOf(scheduled("2026-12-12T10:00:00Z", "2026-12-12T09:00:00Z"))).toEqual({
      end: "Pick an end after the start.",
    });
    expect(errorsOf(scheduled("2026-12-12T10:00:00Z", "2026-12-20T10:00:00Z"))).toEqual({
      end: "Give 7 days at most between the start and the end, the longest this resource allows.",
    });
  });

  it("leave the set times unchecked while the access starts at the approval", () => {
    const values = filledWith({
      start: new Date("2026-12-10T10:00:00Z"),
      end: new Date("2026-12-09T10:00:00Z"),
    });
    expect(errorsOf(values)).toEqual({});
  });

  it("leave the length unchecked while the access starts at a set time", () => {
    const values = scheduled("2026-12-12T10:00:00Z", "2026-12-12T14:00:00Z");
    expect(errorsOf({ ...values, duration: { amount: "", unit: "hours" } })).toEqual({});
  });

  it("move the end with the start, so the access keeps its length within the longest allowed", () => {
    const start = new Date("2026-12-13T09:00:00Z");
    const fourHours = scheduled("2026-12-12T10:00:00Z", "2026-12-12T14:00:00Z");
    expect(RequestAccessModel.movedEnd(fourHours, start, openResource())).toEqual(
      new Date("2026-12-13T13:00:00Z"),
    );
    const tooLong = scheduled("2026-12-12T10:00:00Z", "2026-12-25T10:00:00Z");
    expect(RequestAccessModel.movedEnd(tooLong, start, openResource())).toEqual(
      new Date("2026-12-20T09:00:00Z"),
    );
  });

  it("name the access already held for part of the time asked for", () => {
    const end = new Date("2026-12-11T16:10:00Z");
    const held = [grant("2026-12-11T10:00:00Z", end.toISOString())];
    expect(errorsOf(filledWith(), held)).toEqual({
      level: `You already have Read access until ${Moments.inSentence(end, NOW)}.`,
    });
  });

  it("name access held later when a set time overlaps it", () => {
    const start = new Date("2026-12-12T10:00:00Z");
    const end = new Date("2026-12-12T12:00:00Z");
    const held = [grant(start.toISOString(), end.toISOString())];
    expect(errorsOf(scheduled("2026-12-12T11:00:00Z", "2026-12-12T13:00:00Z"), held)).toEqual({
      level: `You already have Read access from ${Moments.inSentence(start, NOW)} to ${Moments.inSentence(end, NOW)}.`,
    });
  });

  it("let a stronger level, or a time apart, be asked for over access held", () => {
    const held = [grant("2026-12-11T10:00:00Z", "2026-12-11T16:10:00Z")];
    expect(errorsOf(filledWith({ level: "Write" }), held)).toEqual({});
    expect(errorsOf(scheduled("2026-12-11T16:10:00Z", "2026-12-11T17:10:00Z"), held)).toEqual({});
    const revoked = [grant("2026-12-11T10:00:00Z", "2026-12-11T16:10:00Z", true)];
    expect(errorsOf(filledWith(), revoked)).toEqual({});
  });
});
