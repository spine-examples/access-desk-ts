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

import { Durations, type TypedDuration } from "../../domain/time.js";

/**
 * A rule the value of a field keeps.
 *
 * It names what is wrong with the value, or gives nothing when the value
 * passes. It sees the values of the whole form, so it may compare the value
 * with another one, as an end with its start.
 */
export type Validator<Value, Values = unknown> = (
  value: Value,
  values: Values,
) => string | undefined;

/** The rules the forms share. */
export const Validators = {
  /** Builds a rule that a text holds more than spaces. */
  notBlank(message: string): Validator<string> {
    return (text) => (text.trim() === "" ? message : undefined);
  },

  /** Builds a rule that a duration comes to a minute at least. */
  minuteAtLeast(message: string): Validator<TypedDuration> {
    return (duration) => (Durations.secondsOf(duration) === undefined ? message : undefined);
  },

  /** Builds a rule that a duration is no longer than a number of seconds, or a rule any duration passes without a limit. */
  atMost(longest: number | undefined, message: string): Validator<TypedDuration> {
    return (duration) =>
      longest !== undefined && (Durations.secondsOf(duration) ?? 0) > longest ? message : undefined;
  },
};
