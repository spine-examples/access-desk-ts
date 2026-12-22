---
name: protobuf-style
description: >
  Formatting and style conventions for Access Desk Protobuf files. Use whenever
  creating or editing any `.proto` under `packages/*/model/proto`.
  Regenerate after any change; never hand-edit generated output.
---

# Protobuf Style

Conventions for every `.proto` in
`packages/<context>/model/proto/accessdesk/<context>/`.

## File layout (in this order)

1. `/* */` copyright header block.
2. blank line, then `syntax = "proto3";`
3. blank line, then `package accessdesk.<context>;`, with the folder added for a
   file in a sub-folder: `package accessdesk.resources.organization.import;`
4. blank line, then imports — one per line (`google/...` first, then `spine/...`
   and cross-file `accessdesk/...`).
5. blank line, then the messages.

- **4-space** indentation, including nested messages, enums, and `oneof` blocks.
- One blank line right after a message's opening `{`, before the first field or
  field comment. A message-level `option` (e.g. `(entity).kind`) goes immediately
  after `{` with **no** blank line before it.

## Copyright header — `/* */` block

Use a `/* */` block, word for word:

```proto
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
```

## Documentation comments

Use `//` line comments (never `/* */`). Document every message and every field.

Describe only the domain meaning. Do not mention handlers, entity kinds,
routing, storage, queries, clients, generation, or why a field exists for an
implementation. Prefer one short sentence. Add more only for a business rule
that is not clear from the type and field names. The wording follows the
`write-docs` skill.

```proto
// Creates an organization for members and resources.
message CreateOrganization {

    // The ID of the organization to create.
    OrganizationId id = 1;
}
```

A comment of several paragraphs has an empty `//` line between them and one more
after the last, right before what it documents:

```proto
// The end the grant would have once the extension is approved.
//
// It is set once the submission of the request succeeds. A request whose
// submission failed has no proposed end.
//
google.protobuf.Timestamp proposed_end = 2;
```

## File naming

- Split contracts by role **and by aggregate/purpose**, not one file per role.
  The framework classifies by the `_commands`, `_events`, and `_rejections`
  suffixes, so those suffixes are load-bearing.
- **Drop the directory's prefix from its main entity's files.** Each entity
  lives in a directory named for it (`organization/`, `resource/`,
  `access/request/`); for that directory's main entity, omit the redundant
  prefix. In `resource/`, the Resource aggregate's files are `resource.proto`,
  `commands.proto`, `events.proto`, and `rejections.proto`. The state/aggregate
  file keeps the entity's name (`resource.proto`, `organization.proto`,
  `access_request.proto`); its role files are the bare `commands.proto` /
  `events.proto` / `rejections.proto`.
- **A context of one entity keeps it at the root.** The Tenants bounded context
  has the `Tenant` alone, so its files are `accessdesk/tenants/tenant.proto`,
  `commands.proto`, `events.proto`, and `rejections.proto`, in
  `package accessdesk.tenants;`, with no directory of their own.
- **A non-main entity in the same directory keeps its full prefix.**
  `ResourceRegistration` is not the main entity of `resource/`, so its files stay
  `resource_registration.proto`, `resource_registration_commands.proto`, and
  `resource_registration_events.proto`.
- Group a command/event with the aggregate that handles/emits it (`AddResource`
  and `ResourceAdded` are the Organization's, so they live in `organization/`'s
  `commands.proto` and `events.proto`). Shared `identifiers.proto` and
  `values.proto` at the package root are the only unprefixed top-level files,
  apart from the file of a foreign system described below and the files of a
  context of one entity.
- **Value objects stay at the root.** A top-level value object goes to the root
  `values.proto`, `ImportedOrganization` of the organization import included. A
  foreign system the context reads, such as Google Workspace, gets a root file
  named after it (`google_workspace.proto`). Everything of the system goes
  there and nowhere else, the access an organization administrator grants at
  it included (`GoogleWorkspaceAccess`); a foreign system gets no sub-folder.
  The commands, events, and rejections that reach the system are in the
  language of what they feed, such as `ReadOrganizationSource`,
  `OrganizationSourceRead`, and `OrganizationSourceReadingFailed` of the
  import. The commands and events that lead to the reading carry an
  `OrganizationSource` of the root `values.proto`, a `oneof` with a case for
  each outside system, so a new system adds a case.
- **The file of an enum.** A plain enum goes in the general shared file with the
  value objects it serves (`values.proto`). Give an enum a separate file only when
  it is _special_ — carrying custom options and helper logic. Rule of
  thumb: options → separate file; optionless → the general file. An enum that
  lists what Access Desk supports, such as `ImportService`, is a top-level
  type even when one message uses it.
- **Nested messages.** A value that is a part of one message is declared
  **inside** it, and its name does not repeat the parent: the parts of
  `ImportedOrganization` are `ImportedOrganization.Member`, `.ResourceType`, and
  `.Resource`, not `ImportedMember` or `ResourceCandidate`; a choice in a
  command is `ConfirmOrganizationImport.Resource`; a row of an entity's state
  is `OrganizationImport.Resource`. Nest deeper when a part has parts of its
  own: the access levels, the maximum duration, and the sensitivity form the
  `ImportedOrganization.ResourceType.Policy`. A part stays nested even when
  other messages hold it, as an import's state holds
  `ImportedOrganization.ResourceType.Policy` by its full name. Generated TS names it
  `Parent_Child` with schema `Parent_ChildSchema`; its type name becomes
  `pkg.Parent.Child`. Another message may still use a nested value by its full
  name. An enum that the state of a process and its events both use is
  top-level in `values.proto`, as `ImportItemStatus` is.
- **Identifiers are of entities only.** `identifiers.proto` holds the IDs of
  aggregates, process managers, and projections. A value that only tells apart
  the parts of one message, such as the name of an imported type of resource, is
  a nested value object of that message (`ImportedOrganization.ResourceType.Name`).
- **One concept, one message.** A message that repeats an existing one under
  another name is not added: a confirmation carries the types with the chosen
  category and policy as `ImportedOrganization.ResourceType`, the same field
  name `resource_type` included, and a resource of a type of its own carries an
  `ImportedOrganization.ResourceType` too, not a message of its own. The
  options of a `oneof` are named as a pair of the same kind, such as `imported`
  and `own`.
- **Names from the domain.** A message is named after what it is in the
  domain, as `references/architecture.md` names it, not after a word of the
  software such as "setting": a type of resource has a catalog category and a
  policy, as a resource does.
- **A `oneof` that must hold a value says so** with `option (choice).required = true;`
  as its first line, and its docs describe no case where none is set. The
  deprecated `(is_required)` is not used.
- **The place of a nested type.** Right under the field that first uses it:
  `ImportedOrganization.Member` under `member`,
  `ConfirmOrganizationImport.Resource` under `resource`. A type only nested
  types use goes right after the last of them.

## Field naming & order

- **`snake_case`** field names.
- **Repeated fields use the singular noun**, never the plural — `repeated
  AccessLevel access_level`, `repeated OrganizationMember membership` (not
  `access_levels` / `memberships`). The generated TS accessor is the singular
  camelCase name holding an array.
- **Order fields logically, not by when they were added:** identity first, then
  name, then descriptive fields (description, category), then classification and
  policy (sensitivity, access levels, duration), then people (the managers).
  A related family of messages (`RegisterResource`,
  `ResourceRegistrationRequested`, `CreateResource`, the state, the created
  event) shares the same order. While a contract is not
  deployed, renumber freely to keep the order sensible.
- **The act first, the actor last.** The person who acted, such as `prepared_by` or
  `confirmed_by`, is the last field, after what happened and when.

## Message & field options

- The entity id is the **first field** of both the command and the entity state;
  default command routing uses it. Keep it first.
- An ID type can be a **primitive or any value object** — one or
  more fields, as rich as the identity needs. **Name each field for what it
  holds:** `uuid` for an opaque, system-generated id, `value` for a human-readable
  dash-case slug, or a composite of several fields for a naturally compound identity.
- Aggregate state: `option (entity).kind = AGGREGATE;`, and process manager
  state: `option (entity).kind = PROCESS_MANAGER;`. Both also take
  `option (internal_type) = true;`, so only their own context reads them. A
  state clients read itself leaves it out, as the `OrganizationImport` does
  for its organization administrators.
- Do not use `(set_once)` on any field.
- Projection state: `option (entity).kind = PROJECTION;`. A projection is
  public, so clients query it and subscribe to it. Put `(column) = true` only
  on fields that real queries filter or sort by.
- Rejections live in `*rejections.proto`; the model then depends on
  `@spine-event-engine/core`.
- The semantic ID of a signal, the field that identifies what an event or a
  rejection is about, is not required by default. Mark it
  `[(required) = true]` explicitly, e.g.
  `accessdesk.resources.AccessGrantId id = 1 [(required) = true];`.

## Evolution & generation

- Until the first deployed compatibility baseline, keep fields and enum values
  in sequential numeric order after every change.
- **Never hand-edit generated output** (`generated/`, `spine-proto-manifest.json`).
  Regenerate via the pipeline after any `.proto` change (`pnpm run generate`, or
  `pnpm run verify`). Generated files intentionally carry no copyright header.
