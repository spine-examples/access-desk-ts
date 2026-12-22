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

import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

/** Lets React check that every change of the page happens inside `act`. */
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

/**
 * Brings back the byte arrays of Node.
 *
 * jsdom has byte arrays of its own, while the bytes Node encodes stay Node's,
 * so Protobuf would not take them for bytes.
 */
vi.stubGlobal("Uint8Array", (Object.getPrototypeOf(Buffer.prototype) as Uint8Array).constructor);

/** The dialogs shown over the page, as jsdom shows none itself. */
const modals = new WeakSet<Element>();

/** Matches a selector as jsdom does, before `:modal` is added to it. */
const matches = Object.getOwnPropertyDescriptor(Element.prototype, "matches")?.value as (
  this: Element,
  selector: string,
) => boolean;

Object.assign(HTMLDialogElement.prototype, {
  /** Shows a dialog over the page, with the focus on its first part that takes one. */
  showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
    modals.add(this);
    const first =
      this.querySelector<HTMLElement>("[autofocus]") ??
      this.querySelector<HTMLElement>("[tabindex], button:enabled, input:enabled, a[href]");
    first?.focus();
  },

  /** Closes a dialog, and tells so if it was open. */
  close(this: HTMLDialogElement) {
    if (this.hasAttribute("open")) {
      this.removeAttribute("open");
      modals.delete(this);
      this.dispatchEvent(new Event("close"));
    }
  },
});

Object.assign(Element.prototype, {
  /** Matches a selector, also `:modal`, which jsdom does not know. */
  matches(this: Element, selector: string) {
    return selector === ":modal" ? modals.has(this) : matches.call(this, selector);
  },
});

/** Watches no element, as jsdom lays nothing out and no size ever changes. */
class StillObserver implements ResizeObserver {
  observe(): void {
    return;
  }

  unobserve(): void {
    return;
  }

  disconnect(): void {
    return;
  }
}

vi.stubGlobal("ResizeObserver", StillObserver);

/** Scrolls nothing, as jsdom lays nothing out. */
window.scrollTo = () => undefined;

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});
