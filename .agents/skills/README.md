# Skills

This index is a quick orientation aid. Each skill's frontmatter remains the
routing source of truth.

- `interpret-event-storming`: parse a new or updated Event Storming image into the
  canonical board transcription (`references/event-storming.md`), recording any
  architecture-required implementation mapping separately from board evidence.
- `protobuf-style`: apply Access Desk conventions whenever creating or editing a
  `.proto` contract under `packages/*/model/proto`, including file layout,
  documentation, entity options, and append-only schema evolution.
- `spine-handlers`: choose the right Spine decorator
  (`@Assign`/`@Command`/`@React`/`@Subscribe`) and wire an aggregate, projection,
  or process manager under `packages/*/server/src`.
- `write-tests`: lay out and write `BlackBox` tests under
  `packages/*/server/test`, and the `given/` of `packages/app/test` — one file
  per entity plus one process integration,
  `given/` fixtures, generic helper reuse, and event/rejection
  assertions — following the Testing model of `.agents/project.md` and the
  Resources layout.
- `typescript-style`: where functions live, the order of class members, names,
  and settings in TypeScript under `packages/*`.
- `web-client`: where a file of `packages/web` goes, how its components, hooks,
  and tests are written, and how its pages word their messages.
- `write-docs`: the wording of every text — TSDoc, `.proto` comments, READMEs,
  references, commit messages, and PR text.
