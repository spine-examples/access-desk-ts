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
import { Resources } from "../../../domain/resources.js";
import { Durations, type TypedDuration } from "../../../domain/time.js";
import type { FormModel } from "../../../features/validation/form-model.js";
import { Validators } from "../../../features/validation/validators.js";

/** The values of the form that requests the extension of a grant. */
export interface ExtensionValues {
  /** The time to add. */
  readonly duration: TypedDuration;
  /** The reason the member gives. */
  readonly justification: string;
}

/** The time to add the form opens with, in seconds. */
const HOUR = 3_600;

/** The form that requests the extension of a grant. */
export const ExtensionModel = {
  /**
   * Describes the form for a grant.
   *
   * It opens with an hour more, or all the time the grant may still get when
   * that is less. The whole access, the time added included, stays within
   * the longest access the resource allows. The time shows its error at once,
   * as the resource may be read only after the form is made.
   *
   * @param grant the grant to extend
   * @param item the resource of the grant
   * @returns the fields of the form
   */
  of(grant: AccessGrantView, item: ResourceCatalogItem | undefined): FormModel<ExtensionValues> {
    const room = ExtensionModel.roomSeconds(grant, item);
    const allowed = item === undefined ? "" : Resources.longest(item);
    return {
      duration: {
        initial: Durations.typed(Math.min(HOUR, room ?? HOUR)),
        validators: [
          Validators.minuteAtLeast("Give a minute at least."),
          Validators.atMost(
            room,
            `Give ${Durations.label(room ?? 0)} at most: this access may last ${allowed} in all.`,
          ),
        ],
        checkedAtOnce: true,
      },
      justification: {
        initial: "",
        validators: [Validators.notBlank("Give a justification.")],
      },
    };
  },

  /**
   * Counts the seconds a grant may still grow by within the longest access its resource allows.
   *
   * The seconds fill whole minutes, as a member adds a minute at least.
   *
   * @param grant the grant to extend
   * @param item the resource of the grant
   * @returns the seconds left, never below zero, or `undefined` when the resource sets no limit
   */
  roomSeconds(grant: AccessGrantView, item: ResourceCatalogItem | undefined): number | undefined {
    const longest = item === undefined ? undefined : Resources.longestSeconds(item);
    if (longest === undefined || grant.start === undefined || grant.end === undefined) {
      return undefined;
    }
    const held = (timestampDate(grant.end).getTime() - timestampDate(grant.start).getTime()) / 1000;
    return Math.max(0, Math.floor((longest - held) / 60) * 60);
  },

  /**
   * Finds the end a grant gets once a manager approves the time to add.
   *
   * @param duration the time to add
   * @param grant the grant to extend
   * @returns the new end, or `undefined` while no time is added
   */
  proposedEnd(duration: TypedDuration, grant: AccessGrantView): Date | undefined {
    const seconds = Durations.secondsOf(duration);
    return grant.end === undefined || seconds === undefined
      ? undefined
      : new Date(timestampDate(grant.end).getTime() + seconds * 1000);
  },
};
