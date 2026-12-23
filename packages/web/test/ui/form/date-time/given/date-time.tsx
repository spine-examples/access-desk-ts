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

import { fireEvent, render, screen } from "@testing-library/react";
import { useState, type ReactElement } from "react";
import { DayField } from "../../../../../src/ui/form/date-time/day-field.js";
import { TimeField } from "../../../../../src/ui/form/date-time/time-field.js";

/** Tuesday, 22 December 2026, 13:30, the moment the tests pick at. */
export const NOW = new Date(2026, 11, 22, 13, 30);

/** Friday, 5 February 2027, 09:00, the latest moment the tests may pick. */
export const LATEST = new Date(2027, 1, 5, 9, 0);

/** The moment a field of a test holds. */
let held = NOW;

/** Finds the moment the field holds. */
export function heldMoment() {
  return held;
}

/** Shows a field of a moment that keeps what the person gives it. */
function Kept({
  start,
  field: Field,
}: {
  readonly start: Date;
  readonly field: typeof DayField | typeof TimeField;
}): ReactElement {
  const [value, setValue] = useState(start);
  held = value;
  return (
    <Field
      label="Start"
      value={value}
      earliest={NOW}
      latest={LATEST}
      now={NOW}
      wrong={false}
      note={undefined}
      onChange={setValue}
    />
  );
}

/** Shows the field of a day, and opens its calendar. */
export function openCalendar(start = NOW) {
  render(<Kept start={start} field={DayField} />);
  fireEvent.click(dayButton());
}

/** Shows the field of a time. */
export function showTime(start = NOW) {
  render(<Kept start={start} field={TimeField} />);
}

/** Finds the button that opens the calendar. */
export function dayButton() {
  return screen.getByLabelText("Start");
}

/** Names the day of the calendar that holds the keyboard focus, or nothing when none does. */
export function focusedDay() {
  return (document.activeElement as HTMLElement | null)?.dataset.day;
}

/** Presses keys of the calendar one after another, each where the focus is. */
export function press(...keys: readonly string[]) {
  for (const key of keys) {
    fireEvent.keyDown(document.activeElement ?? document.body, { key });
  }
}

/** Turns the calendar to another month by its button, pressed from the keyboard. */
export function turn(button: "The month before" | "The month after") {
  const found = screen.getByLabelText<HTMLButtonElement>(button);
  found.focus();
  fireEvent.click(found);
  return found;
}

/** Finds a part of the typed time. */
export function part(name: "hours" | "minutes") {
  return screen.getByLabelText<HTMLInputElement>(`Start, ${name}`);
}

/** Types characters one after another, each into the part that holds the focus. */
export function type(characters: string) {
  for (const character of characters) {
    insert(character);
  }
}

/** Puts characters at once into the part that holds the focus, as a paste does. */
export function insert(characters: string) {
  const input = document.activeElement as HTMLInputElement;
  fireEvent.input(input, { data: characters, target: { value: `${input.value}${characters}` } });
}

/** Empties a part of the typed time, as deleting its digits does. */
export function empty(input: HTMLInputElement) {
  fireEvent.input(input, { target: { value: "" } });
}
