---
name: spine-handlers
description: >
  Implement or fix a Spine TS handler — an Aggregate, Projection, Process
  Manager, or standalone handler and its decorated methods — under
  `packages/*/server/src`. Use whenever
  choosing a decorator (`@Assign`/`@Command`/`@React`/`@Subscribe`), wiring a
  command→event→projection slice, or a same-server saga.
---

# Spine Handlers

Pick the decorator and wiring from the rules below instead of reverse-engineering
the framework source. `references/spine-ts.md` (Bounded contexts and handlers)
is the authoritative reference; this skill is the fast path plus the traps.

## Choose the decorator

First parameter = trigger signal; return type = what it produces.

| Decorator    | Trigger → produces             | Valid on                                  |
| ------------ | ------------------------------ | ----------------------------------------- |
| `@Assign`    | command → event(s)             | Aggregate, PM, `AsyncCommandHandler`      |
| `@Command`   | event **or** command → command | PM, `AbstractCommander`                   |
| `@React`     | event → event(s)               | PM                                        |
| `@Subscribe` | event → `void` (mutates state) | Projection                                |

## Wire a slice

1. Author the `.proto`: mark entity state `option (entity).kind = AGGREGATE |
   PROJECTION | PROCESS_MANAGER` (use the `protobuf-style` skill). The entity id
   is the **first field**; a message id can be a primitive wrapper or any value
   object.
2. Generate the model, then write the decorated class under the matching domain
   path in `packages/<ctx>/server/src` (for example,
   `src/access/request/access-request-process.ts` mirrors
   `model/proto/accessdesk/resources/access/request/`).
3. Register it in the context factory: `.add(EntityClass)` (or
   `.add(EntityClass, { eventRouting })` for exact routing). Re-run the context
   `server`'s `handlers`, which writes
   `generated/spine-bootstrap.ts`, which the context factory imports first; keep
   that import.
4. Prove it with a `BlackBox` test importing the context from `dist/` (see
   `references/spine-ts.md`, Testing boundaries).

A projection subscribes to the events of aggregates wherever an aggregate event
carries what the view shows, and to the events of a process manager only for
what exists in the process alone, such as how far it came or why it failed.

## Standalone handlers

A handler that keeps no state, such as the reading of an outside system, is a
standalone handler. It extends `AsyncCommandHandler` for an `async` `@Assign`
that waits for an outside system, or `AbstractCommander` for a `@Command`. The
context factory registers an instance, `.addAssignee(new Handler(...))` or
`.addCommandDispatcher(new Handler())`, with the services it needs passed to
its constructor, and `handlers` generates its metadata as for an entity.

The outside systems stay behind a port, and their adapters are plain code,
not handlers. `OrganizationSourceReading` takes the `OrganizationSourceReader`s
the context is assembled with, and reads through the one for the kind of the
`OrganizationSource` that `ReadOrganizationSource` carries. A standalone
handler has no `this.select`, so a rule on an entity's state, such as an
import confirmed already, stays in the entity, which checks it before it sends
the command.
An `@Assign` that needs the tenant takes the `CommandContext` as its second
parameter.

## Copying messages (`clone`)

protobuf-es never deep-copies a nested message — `create(Schema, { field: msg })`
and `draft.field = msg` both keep the **same reference** as `msg`, and inbound
signals (`this.id`, an event's or command's fields) are framework-owned and must
be treated as read-only. `clone(schema, msg)` is the only independent copy. One
question decides it: _is this borrowed sub-message mutated in place after it is
attached?_

| Scenario                                                           | Clone?                                              |
| ------------------------------------------------------------------ | --------------------------------------------------- |
| Routing callback returns an id (`route(S, (c) => [c.orgId])`)      | no — read-only; guard `undefined`, don't `!`        |
| Field read or comparison (`event.person.uuid`)                     | no                                                  |
| Produce an event/command (`create(EventSchema, { id: this.id })`)  | no — serialized then emitted, never mutated         |
| One-shot `this.update((d) => { d.id = event.id ?? this.id })`      | no — assigned then returned                         |
| Store a borrowed sub-message in state later mutated in place       | **yes** — clone on store (or rebuild with `create`) |
| Mutate a borrowed sub-message after attaching it                   | **yes** — clone first                               |

Rule of thumb: **clone only right before mutating a borrowed sub-message in
place**; routing, reads, emit-then-forget, and one-shot assignment need none.
Prefer building fresh messages with `create(...)` over mutating borrowed ones —
then `clone` is almost never needed. Also: `!` on an optional proto field fails
lint (`no-non-null-assertion`); use an `=== undefined` guard, which also handles
the field-absent case the assertion silently ignores. Depth in
`references/spine-ts.md` (Bounded contexts and handlers).

## Reading another entity's state

A process manager reads other entities with `this.select(query).read()`, given
a generated query: `ResourceCatalogItemQuery.create().byId(id).build()` for
one, `.byId(...ids)` or a column condition such as `.requester().is(person)` for
many — **one query, not a loop of reads.** `read()` returns an array, so one
state is `const [item] = …`. A query by id returns deleted states too; add
`.deleted().is(false)` when a deleted one must not count. It reads a
projection, from the same stand the public client queries. Aggregates and process managers are internal
and not visible to queries; the Organization Import process alone is public,
for its organization administrators to read. Reads are eventually
consistent; the caller already waited on delivery, so the state is present.

## A rejection is a business fact

Declare a rejection only for a turn-down that has business meaning and can
really arrive from whoever sends the command. A state that only a wrongly written
handler or a wrong client could cause, such as a server-only command arriving in
a state its issuer never sends it in, or a command naming something that does
not exist, is a plain `throw new Error(...)`. A validation rule cannot catch
such a case, because it sees the command alone and not the entity's state.

## Declare only the rejections a handler can produce

`@Throws` lists exactly the rejections that handler can actually raise. When two
commands share a validation helper but one variant skips a check (an extension
renews an existing grant, so it skips the level and duplicate checks a first-time
request runs), its handler must run only the applicable checks and list only
their rejections — do not copy the sibling's `@Throws`. A rejection that "can't
happen in theory" for a variant should be impossible to reach, not merely
unlikely.

## Traps that cost time (avoid all of these)

- **Handler codegen needs the model *built*, not just generated.** `spine-proto
  handlers` resolves handler signatures against the model package's compiled
  types, so run the model package's `build` (`spine-proto generate && tsc -b`),
  not only `generate`, before `handlers` in the server — otherwise it
  reports `INVALID_SIGNAL_TYPE`/`UNSUPPORTED_RETURN_TYPE` against current code.

- **Business rejections ack `ok`.** Delivery is deferred; a thrown generated
  rejection fires async and never reaches the post outcome. Prove it with
  `expectRejection` of `@access-desk/testing/event-recording`, not by the ack.
  Validation errors ack `error`.
- **Clean build after cross-package contract changes.** `tsc -b` won't recompile
  a dependent when only a dependency's generated types changed; force-rebuild or
  wipe `dist`/`*.tsbuildinfo` before trusting `verify`.
- **Swallowed `COMMAND_POST_ERROR`.** A failed post hides its real cause behind a
  generic ack; temporarily log in the `catch` of `#post` in
  `@spine-event-engine/server/dist/services/spine-services.js` to see it, then
  restore `node_modules`. Never commit or leave those edits.
