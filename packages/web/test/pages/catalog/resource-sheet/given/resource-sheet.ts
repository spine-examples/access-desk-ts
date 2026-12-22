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

import { fireEvent, within } from "@testing-library/react";
import { panel, pressIn } from "../../../../app/given/workspace.js";
import { settle } from "../../../../given/scripted-server.js";

/** Opens the form that requests access from the panel of a resource. */
export async function openForm() {
  await pressIn(await panel("Resource details"), "Request access");
  return panel("Request access");
}

/** Picks an access level in the form. */
export async function pickLevel(form: HTMLElement, level: string) {
  await settle(() => {
    fireEvent.click(within(form).getByRole("radio", { name: new RegExp(`^${level}`, "u") }));
  });
}

/** Finds the button that submits the form. */
export function submitButton(form: HTMLElement) {
  return within(form).getByRole<HTMLButtonElement>("button", { name: "Submit request" });
}
