# Access Desk Development Process

## Scope

This process keeps a demo-sized project production-shaped without copying the
large autonomous-release protocol of the Spine TS framework repository. It
governs planning, multi-agent coordination, implementation, review, and
verification. It does not authorize commits, pushes, deployments, external
messages, or production mutations.

## Change classification

Classify work before editing:

- **Micro:** local documentation, configuration, or behavior-preserving cleanup
  with no domain or public-contract change.
- **Standard:** one bounded behavior slice with local contracts, handlers,
  projections, UI, or tests.
- **High-risk:** new bounded context; Event Storming replacement; public/wire
  contract; tenant/security boundary;
  same-server command delivery; delivery strategy or Process Manager inbox
  durability; persistence
  transaction/index; concurrency; idempotency; migration; or cross-context
  choreography.

Micro work may be done directly. Standard work should have one bounded
implementation owner and focused behavior tests. High-risk work starts with a
requirements/architecture pass and explicit acceptance criteria.

## Canonical change flow

1. Read only the relevant root references and source files.
2. State the behavior to change, affected bounded contexts, acceptance criteria,
   assumptions, exclusions, and failure modes.
3. For an Event Storming update, first replace the canonical current model
   snapshot — the aggregates, process managers, and their command→event
   transitions the board shows — before changing code.
4. Change the Proto contracts first when the behavior crosses a context
   boundary.
5. Generate code; never patch generated output.
6. Implement one vertical behavior slice, including the projection/client
   effect needed to observe it.
7. Run deterministic focused checks before specialist review.
8. Run only the review lanes relevant to the changed risk, but record why an
   obvious lane is not applicable.
9. Return one consolidated correction batch to the current implementation
   owner; avoid rediscovering the same code in a new fixer.
10. Run the relevant completion verification once the change converges and
    report evidence and remaining limitations.

## Protobuf evolution

The project has no deployed compatibility baseline. Keep message fields and
enum values sequential. Define a compatibility policy before changing deployed
wire contracts.

## Review lanes

Apply lanes based on changed behavior:

- **Style and maintainability:** ownership, naming, duplication, TypeScript
  structure, test quality, and forbidden context coupling.
- **Documentation:** reference accuracy, user-facing behavior, limitations,
  links, and claims versus implementation.
- **TypeScript/API/Proto:** exported types, generated/runtime agreement, schema
  evolution, message compatibility, registry composition, and accidental public
  API.
- **Performance/reliability:** concurrency, transaction boundaries, retry,
  idempotency, ordering, replay, cleanup, shutdown, bounded work, Process
  Manager reconstruction, and crash recovery.
- **Security:** tenant isolation, actor trust, authorization, `Any` allowlisting,
  payload limits and unpacking, fixed same-server routing, sensitive logging,
  session handling, resource exhaustion, and dependencies. This is required for
  a release and for any changed trust boundary.

## Verification ladder

Use the cheapest evidence that proves the current step, then broaden at
convergence:

1. generation or schema validation for changed Proto;
2. targeted typecheck/lint for the affected package;
3. deterministic unit tests;
4. affected-context BlackBox tests;
5. choreography and crash/replay tests for a change that crosses contexts;
6. gateway tests, in `packages/app/test/gateway`, for sign-in, sessions,
   authorization, and subscriptions;
7. `pnpm run verify`: build, typecheck, lint, and every test.

Every test of the servers keeps its data in PostgreSQL, on the server
`ACCESS_DESK_DATABASE_*` names, so the server must be running, as
`pnpm run postgres:start` runs it. CI runs `pnpm run check` and then
`pnpm run test` against PostgreSQL 18.6.

The tests of the web client need no PostgreSQL, and
`pnpm exec vitest run --project web` runs them alone. They draw no page, so a
change to the layout or the styles is also checked by hand in a browser.

Do not use arbitrary sleeps for domain-time tests. Use a test time provider
installed through Spine's `Time` and bounded eventual assertions only for
truly asynchronous propagation.

A test never makes a process react in a state it cannot be in. It starts the
process instead of giving the commands the process gives, and gives such a
command itself only after the process has run, as when a delivery is
repeated.

Cross-package contract changes need a clean build to be trusted. Because a
package consumes another through `node_modules` (not a TS project reference),
`tsc -b` does not recompile it when only the dependency's `.proto`/`.d.ts`
changed — reporting a misleading green against stale types. After a `model`
package's contracts change, force-rebuild dependents (`tsc -b --force`, or delete
`dist/` and `*.tsbuildinfo`) before trusting `verify`. Instrumenting
`node_modules` to diagnose a rejection or delivery question is legitimate, but
restore the files and remove the debug afterward; never commit or leave
`node_modules` edits.

Completion reports must name the commands run, outcomes, untested boundaries,
and any follow-up decision. A passing local BlackBox test must not be described
as proof of cross-process, browser, authentication, or production database
behavior.

## Repository hygiene

- Preserve `PRD.md` and unrelated `.idea`/worktree changes.
- Do not commit, push, branch, tag, or modify remotes without explicit user
  authorization.
- Do not fetch/install/upgrade dependencies merely to inspect APIs. Use installed
  sources and the matching local Spine TS checkout first; request network or
  install permission only when implementation actually needs it.
- Never store credentials, provider tokens, production identifiers, or sensitive
  Event Storming artifacts in repository guidance.
