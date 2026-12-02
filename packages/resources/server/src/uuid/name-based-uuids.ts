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
import { createHash } from "node:crypto";

/**
 * Name-based UUIDs, version 5 of RFC 9562: the same name in the same namespace
 * always gives the same UUID.
 */
export const NameBasedUuids = {
  /**
   * Computes the name-based UUID of a name in a namespace.
   *
   * @param namespace The UUID of the namespace, in its usual hyphenated form.
   * @param name The name within the namespace.
   * @returns The UUID, in its usual hyphenated form.
   */
  of(namespace: string, name: string): string {
    const bytes = createHash("sha1")
      .update(Buffer.from(namespace.replaceAll("-", ""), "hex"))
      .update(name, "utf8")
      .digest()
      .subarray(0, 16);
    // The version, 5, and the variant of RFC 9562.
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = bytes.toString("hex");
    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join("-");
  },
};
