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
import { Grants } from "../../src/domain/grants.js";
import { Moments } from "../../src/domain/time.js";
import { grant } from "./given/grants.js";
import { NOW } from "./given/now.js";
import { at, extensionUntil } from "./given/requests.js";

describe("Grants should", () => {
  it("find the latest change of a grant among its granting, extension, and revocation", () => {
    const granted = { ...grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z") };

    expect(Grants.updated({ ...granted, whenGranted: at("2026-12-11T14:50:00Z") })).toEqual(
      at("2026-12-11T14:50:00Z"),
    );
    expect(
      Grants.updated({
        ...granted,
        whenGranted: at("2026-12-11T14:50:00Z"),
        whenExtended: at("2026-12-11T15:10:00Z"),
        whenRevoked: at("2026-12-11T15:00:00Z"),
      }),
    ).toEqual(at("2026-12-11T15:10:00Z"));
    expect(Grants.updated(granted)).toBeUndefined();
  });

  it("find a grant ended by its revocation, or by the end of its period", () => {
    const ended = grant("2026-12-03T10:00:00Z", "2026-12-03T14:00:00Z");
    const revoked = grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z", true);

    expect(Grants.endedAt(ended)).toEqual(at("2026-12-03T14:00:00Z"));
    expect(Grants.endedAt({ ...revoked, whenRevoked: at("2026-12-11T15:00:00Z") })).toEqual(
      at("2026-12-11T15:00:00Z"),
    );
  });

  it("find a grant active within its period, later before it, and ended after it", () => {
    expect(Grants.stateOf(grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z"), NOW)).toBe(
      "active",
    );
    expect(Grants.stateOf(grant("2026-12-14T09:00:00Z", "2027-01-14T09:00:00Z"), NOW)).toBe(
      "later",
    );
    expect(Grants.stateOf(grant("2026-12-03T10:00:00Z", "2026-12-03T14:00:00Z"), NOW)).toBe(
      "ended",
    );
  });

  it("find a revoked grant revoked, whatever its period", () => {
    expect(Grants.stateOf(grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z", true), NOW)).toBe(
      "revoked",
    );
  });

  it("count a grant ended after its period or once revoked, and not before", () => {
    const active = ["2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z"] as const;

    expect(Grants.hasEnded(grant(...active), NOW)).toBe(false);
    expect(Grants.hasEnded(grant("2026-12-14T09:00:00Z", "2027-01-14T09:00:00Z"), NOW)).toBe(false);
    expect(Grants.hasEnded(grant("2026-12-03T10:00:00Z", "2026-12-03T14:00:00Z"), NOW)).toBe(true);
    expect(Grants.hasEnded(grant(...active, true), NOW)).toBe(true);
  });

  it("say until when a grant lasts, when it starts, or how it ended", () => {
    const start = new Date("2026-12-11T14:50:00Z");
    const end = new Date("2026-12-11T16:50:00Z");
    const [starts, ends] = [start.toISOString(), end.toISOString()];

    expect(Grants.standing(grant(starts, ends), NOW)).toBe(
      `Active until ${Moments.inSentence(end, NOW)}.`,
    );
    expect(Grants.standing(grant(ends, "2026-12-12T09:00:00Z"), NOW)).toBe(
      `Starts ${Moments.inSentence(end, NOW)}.`,
    );
    expect(Grants.standing(grant("2026-12-11T09:00:00Z", starts), NOW)).toBe(
      `Ended ${Moments.inSentence(start, NOW)}.`,
    );
    expect(Grants.standing(grant(starts, ends, true), NOW)).toBe(
      "A manager revoked it before its end.",
    );
  });

  it("say what the extension of active access asks for, and nothing of it once the access ended", () => {
    const until = new Date("2026-12-11T18:50:00Z");
    const extension = extensionUntil(until.toISOString());
    const active = grant("2026-12-11T14:50:00Z", "2026-12-11T16:50:00Z");
    const ended = grant("2026-12-11T09:00:00Z", "2026-12-11T14:50:00Z");

    expect(Grants.standing(active, NOW, extension)).toBe(
      `${Grants.standing(active, NOW)} Extension requested until ${Moments.inSentence(until, NOW)}. Awaits a manager's decision.`,
    );
    expect(Grants.standing(ended, NOW, extension)).toBe(Grants.standing(ended, NOW));
  });

  it("name the period of a grant, and nothing while it has no end", () => {
    const start = new Date("2026-12-11T14:50:00Z");
    const end = new Date("2026-12-11T16:50:00Z");
    const held = grant(start.toISOString(), end.toISOString());

    expect(Grants.periodOf(held, NOW)).toBe(Moments.period(start, end, NOW));
    delete held.end;
    expect(Grants.periodOf(held, NOW)).toBeUndefined();
  });

  it("find the share of a grant's period that has passed", () => {
    expect(Grants.used(grant("2026-12-11T15:00:00Z", "2026-12-11T16:20:00Z"), NOW)).toBe(0.5);
    expect(Grants.used(grant("2026-12-14T09:00:00Z", "2027-01-14T09:00:00Z"), NOW)).toBe(0);
    expect(Grants.used(grant("2026-12-03T10:00:00Z", "2026-12-03T14:00:00Z"), NOW)).toBe(1);
  });

  it("find the shares of a grant and of its requested extension on one scale", () => {
    const extended = grant("2026-12-11T15:00:00Z", "2026-12-11T16:20:00Z");
    const until = new Date("2026-12-11T17:40:00Z");
    expect(Grants.used(extended, NOW, until)).toBe(0.25);
    expect(Grants.added(extended, until)).toBe(0.5);
    expect(Grants.added(extended, new Date("2026-12-11T16:00:00Z"))).toBe(0);
  });
});
