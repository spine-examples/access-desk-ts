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

import { NameBasedUuids } from "../../src/uuid/name-based-uuids.js";

/** The DNS namespace of RFC 9562. */
const DNS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

describe("NameBasedUuids should", () => {
  it("compute the UUID RFC 9562 gives for its example name", () => {
    expect(NameBasedUuids.of(DNS, "www.example.com")).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
  });

  it("give another UUID in another namespace", () => {
    const other = "6ba7b811-9dad-11d1-80b4-00c04fd430c8";

    expect(NameBasedUuids.of(other, "www.example.com")).not.toBe(
      NameBasedUuids.of(DNS, "www.example.com"),
    );
  });
});
