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
import { Sensitivity } from "@access-desk/resources-model/generated/accessdesk/resources/values_pb.js";
import { Resources } from "../../src/domain/resources.js";
import { resourceOf } from "./given/resources.js";

describe("Resources should", () => {
  it("classify a resource from the least to the most sensitive, and leave an unset class out", () => {
    expect(Resources.classification(resourceOf(Sensitivity.INTERNAL))).toMatchObject({
      label: "Internal",
      sensitivity: Sensitivity.INTERNAL,
    });
    expect(Resources.classification(resourceOf(Sensitivity.RESTRICTED))?.sensitivity).toBe(
      Sensitivity.RESTRICTED,
    );
    expect(Resources.classification(resourceOf(Sensitivity.CONFIDENTIAL))).toMatchObject({
      label: "Confidential",
      sensitivity: Sensitivity.CONFIDENTIAL,
    });
    expect(Resources.classification(resourceOf(Sensitivity.S_UNSPECIFIED))).toBeUndefined();
  });
});
