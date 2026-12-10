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

/**
 * The types of every message of Access Desk, for the tests and the servers
 * they start.
 *
 * A server built with `spine-proto build` carries them inside. The tests run
 * the compiled packages instead, so Node loads this module first, with
 * `--import`, and it points the framework at the catalog the build of
 * `packages/app` writes.
 */

import { registerHooks } from "node:module";

/** The catalog of the types of every message of Access Desk. */
const CATALOG = new URL(
  "../../app/dist/application-generated/application-proto.js",
  import.meta.url,
).href;

/** The name the framework imports the catalog under. */
const CATALOG_IMPORT = "#spine-application-proto";

/** The folder of the framework's core package, the only one that imports the catalog. */
const CORE = "/@spine-event-engine/core/";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === CATALOG_IMPORT && context.parentURL?.includes(CORE) === true) {
      return { shortCircuit: true, url: CATALOG };
    }
    return nextResolve(specifier, context);
  },
});
