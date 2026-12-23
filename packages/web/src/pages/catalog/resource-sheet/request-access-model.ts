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

import { timestampDate } from "@bufbuild/protobuf/wkt";
import type { AccessGrantView } from "@access-desk/resources-model/generated/accessdesk/resources/access/grant/resource_access_pb.js";
import type { ResourceCatalogItem } from "@access-desk/resources-model/generated/accessdesk/resources/resource/resource_pb.js";
import type { AccessPeriod } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Grants } from "../../../domain/grants.js";
import { Periods } from "../../../domain/periods.js";
import { Resources } from "../../../domain/resources.js";
import { Durations, Moments, type TypedDuration } from "../../../domain/time.js";
import type { FormModel } from "../../../features/validation/form-model.js";
import { Validators } from "../../../features/validation/validators.js";

/** The time a request asks for: from the approval, or between a set start and end. */
export type When = "approval" | "scheduled";

/** The values of the form that requests access to a resource. */
export interface RequestAccessValues {
  /** The name of the access level requested. */
  readonly level: string | undefined;
  /** The kind of period requested. */
  readonly when: When;
  /** The length of access that starts at the approval. */
  readonly duration: TypedDuration;
  /** The start of the access at a set time. */
  readonly start: Date;
  /** The end of the access at a set time. */
  readonly end: Date;
  /** The reason the member gives. */
  readonly justification: string;
}

/** The length of a minute, the finest step of a set start or end, in milliseconds. */
const MINUTE_MS = 60_000;

/** The length of half an hour, the step the form rounds its first set start to, in milliseconds. */
const HALF_HOUR_MS = 30 * MINUTE_MS;

/** The length of access the form opens with, in seconds. */
const HOUR = 3_600;

/** The form that requests access to a resource. */
export const RequestAccessModel = {
  /**
   * Describes the form for a resource at a moment.
   *
   * It opens with the weakest level of the resource and an hour of access, or
   * the longest the resource allows when that is less.
   * The level is wrong while the member already holds the same or a stronger
   * one for any part of the time asked for, as the server does not start such
   * a request. That and time passing alone may make the level and the set
   * times wrong, so they show their errors at once.
   *
   * @param item the resource
   * @param now the current moment
   * @param held the member's grants of access to the resource
   * @returns the fields of the form
   */
  of(
    item: ResourceCatalogItem,
    now: Date,
    held: readonly AccessGrantView[],
  ): FormModel<RequestAccessValues> {
    const levels = Resources.levels(item);
    const longest = Resources.longestSeconds(item);
    const allowed = Resources.longest(item);
    const length = Math.min(HOUR, longest ?? HOUR);
    const start = nextStep(now, HALF_HOUR_MS);
    return {
      level: {
        initial: levels[0]?.name,
        validators: [
          (level) =>
            levels.some(({ name }) => name === level) ? undefined : "Pick an access level.",
          (_, values) => heldError(values, item, now, held),
        ],
        checkedAtOnce: true,
      },
      when: { initial: "approval", validators: [] },
      duration: {
        initial: Durations.typed(length),
        askedWhen: ({ when }) => when === "approval",
        validators: [
          Validators.minuteAtLeast("Give a minute at least."),
          Validators.atMost(longest, `Give ${allowed} at most, the longest this resource allows.`),
        ],
      },
      start: {
        initial: start,
        askedWhen: ({ when }) => when === "scheduled",
        validators: [(moment) => (moment > now ? undefined : "Pick a start in the future.")],
        checkedAtOnce: true,
      },
      end: {
        initial: new Date(start.getTime() + length * 1000),
        askedWhen: ({ when }) => when === "scheduled",
        validators: [
          (moment, values) => (moment > values.start ? undefined : "Pick an end after the start."),
          (moment, values) =>
            moment <= (RequestAccessModel.latestEnd(values.start, item) ?? moment)
              ? undefined
              : `Give ${allowed} at most between the start and the end, the longest this resource allows.`,
        ],
        checkedAtOnce: true,
      },
      justification: {
        initial: "",
        validators: [Validators.notBlank("Give a justification.")],
      },
    };
  },

  /** Finds the earliest start a member may pick: the first whole minute after a moment. */
  earliestStart(now: Date): Date {
    return nextStep(now, MINUTE_MS);
  },

  /** Finds the earliest end a member may pick: a minute after the start. */
  earliestEnd(start: Date): Date {
    return new Date(start.getTime() + MINUTE_MS);
  },

  /** Finds the latest end a member may pick after a start, or nothing if the resource sets no limit. */
  latestEnd(start: Date, item: ResourceCatalogItem): Date | undefined {
    const longest = Resources.longestSeconds(item);
    return longest === undefined ? undefined : new Date(start.getTime() + longest * 1000);
  },

  /**
   * Finds the end that keeps the length of the access once its start moves.
   *
   * The length stays a minute at least, and within the longest access the
   * resource allows.
   */
  movedEnd(values: RequestAccessValues, start: Date, item: ResourceCatalogItem): Date {
    const kept = start.getTime() + values.end.getTime() - values.start.getTime();
    const earliest = RequestAccessModel.earliestEnd(start).getTime();
    const latest = RequestAccessModel.latestEnd(start, item)?.getTime() ?? kept;
    return new Date(Math.max(earliest, Math.min(kept, latest)));
  },

  /** Builds the period the values ask for, or nothing while its time is not valid. */
  periodOf({ when, duration, start, end }: RequestAccessValues): AccessPeriod | undefined {
    if (when === "scheduled") {
      return end > start ? Periods.scheduled(start, end) : undefined;
    }
    const seconds = Durations.secondsOf(duration);
    return seconds === undefined ? undefined : Periods.fromApproval(seconds);
  },
};

/** Finds the first moment after another one that a step of the clock falls on. */
function nextStep(after: Date, stepMs: number): Date {
  return new Date((Math.floor(after.getTime() / stepMs) + 1) * stepMs);
}

/**
 * Names the access the member already holds for the time asked for, at its level or a stronger one.
 *
 * Time asked for from the approval counts from the current moment, as the
 * server checks it when the request is sent.
 */
function heldError(
  values: RequestAccessValues,
  item: ResourceCatalogItem,
  now: Date,
  held: readonly AccessGrantView[],
): string | undefined {
  const level = Resources.levels(item).find((offered) => offered.name === values.level);
  const asked = askedTime(values, now);
  if (level === undefined || asked === undefined) {
    return undefined;
  }
  for (const grant of held) {
    if (
      grant.accessLevel === undefined ||
      grant.start === undefined ||
      grant.end === undefined ||
      grant.accessLevel.rank < level.rank ||
      Grants.hasEnded(grant, now)
    ) {
      continue;
    }
    const start = timestampDate(grant.start);
    const end = timestampDate(grant.end);
    if (start < asked.end && asked.start < end) {
      return Grants.stateOf(grant, now) === "active"
        ? `You already have ${grant.accessLevel.name} access until ${Moments.inSentence(end, now)}.`
        : `You already have ${grant.accessLevel.name} access from ${Moments.inSentence(start, now)} to ${Moments.inSentence(end, now)}.`;
    }
  }
  return undefined;
}

/** Finds the time the values ask for, or nothing while they give no length. */
function askedTime(
  { when, duration, start, end }: RequestAccessValues,
  now: Date,
): { readonly start: Date; readonly end: Date } | undefined {
  if (when === "scheduled") {
    return { start, end };
  }
  const seconds = Durations.secondsOf(duration);
  return seconds === undefined
    ? undefined
    : { start: now, end: new Date(now.getTime() + seconds * 1000) };
}
