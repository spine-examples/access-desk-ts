---
name: typescript-style
description: >
  Code conventions for Access Desk TypeScript under `packages/*/src` and
  `packages/*/test`: where functions live, the order of class members, names,
  and settings. Use whenever writing or restructuring
  TypeScript in this repository.
---

# TypeScript Style

Docs on the code follow the `write-docs` skill; handlers follow the
`spine-handlers` skill.

## Where functions live

- Everything a module exports is grouped in a named object, such as
  `export const Things = { read() {}, build() {} }`, in a companion object that
  shares its type's name, such as `Gateway.start()` returning `Gateway`, or in a
  class. A class with only static members is rejected by the linter
  (`no-extraneous-class`), so it becomes an object. Test givens under
  `test/**/given/` are the exception and export plain functions, as the
  `write-tests` skill shows. React components and hooks are the other
  exception, as [React in the web client](#react-in-the-web-client) says.
- A helper used only inside its module is a plain, non-exported `function` at
  module level. It is not added to the exported object for reuse, and no second
  private object is made for it. A module's public surface never grows for
  internal reuse.
- A helper that works with an entity's own messages, such as reading its
  confirmation command, is a private `#` method of that entity. A plain
  transformation unrelated to the entity's messages stays a module function.
- A one-off helper can be a local arrow inside the only method that uses it.
- An object's method is not passed as a value (`unbound-method`); it is wrapped
  in an arrow, or the whole object is passed.
- Object constants are not hoisted, so one is defined before anything that
  calls it while the module loads.
- Exported members carry explicit return types; `isolatedDeclarations` is on.

## React in the web client

`packages/web` writes React the way React's own docs and tools expect it.
Grouping components and hooks in objects hides them from the React Compiler
rules of `eslint-plugin-react-hooks`, breaks Fast Refresh for an object that
mixes components with other members, and shows every component in DevTools by
its key alone, such as `Page`.

- A component is an exported `function` with a name unique in the client and
  a file named after it in kebab-case: `CatalogPage` in `catalog-page.tsx`.
  A file may export a few small components of one family, such as the badges
  of a status. A component used only in its file is a plain, non-exported
  `function` there.
- A hook is an exported `function useX()` in a `use-*.ts` or `use-*.tsx` file,
  or next to the context it reads.
- A context lives in a `*-context.ts` file with the hooks that read it, and its
  provider is a component in its own `.tsx` file. A `.tsx` file exports only
  components and their props, so Fast Refresh keeps its state on an edit.
- Props are an `interface` named after the component, such as
  `CatalogPageProps`, exported only when another module needs it.
- Call sites import components and hooks by name. There are no barrel
  `index.ts` files.
- Modules without React, such as `domain/` and most of `api/`, keep the named
  objects above.

## Order of class members

Inside a class, each private method sits directly under the public method that
calls it first, and the helpers it calls follow it. Private methods are not
gathered at the end of the class. This order applies to the class being worked
on; other files are never reordered unasked.

## Names

- A name says what the thing is: `OWN_CALL_PREFIX`, not `OWN_CALL`, for a
  prefix.
- Commands, events, and methods are named in the words of whoever does the
  action, as the business says it, not after the way the software splits the
  work.
- Rejections have no articles: `NotResourceManager`, not `NotAResourceManager`.

## Errors and rejections

A plain `throw new Error(...)` or a rejection is chosen by the rules of the
`spine-handlers` skill.

## Settings

Every setting lives in the `.env` at the repository root, with a line in
`.env.example`. Each one is mandatory: no default hidden in code, no setting
that can be derived from others, and host and port pairs instead of URL
settings. A reader of settings throws one error that names every missing one.

## Infrastructure

An infrastructure piece, such as the tenant index, a storage group, or a
small server, follows Spine's guides and examples: `docs/USER_GUIDE.md`,
`docs/STORAGE_LAYOUT.md`, and `examples/*` on `origin/master` of the Spine TS
checkout. When asked to study and propose, options with a recommendation come
first and building waits for the choice.
