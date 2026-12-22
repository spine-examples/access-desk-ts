---
name: web-client
description: >
  Write or change the React client of Access Desk in `packages/web`: where a
  file goes, how components and hooks are written, how a page words its
  messages, and how it is tested. Use whenever creating or editing a page,
  component, hook, text, or test under `packages/web`.
---

# Web Client

The code also follows the `typescript-style` skill, and its docs the
`write-docs` skill.

## Where a file goes

`packages/web/src` has six folders, and no other is added next to them:

| Folder      | What it holds                                                  |
| ----------- | -------------------------------------------------------------- |
| `app/`      | the routes, the frame of the pages, and the pages for an error |
| `pages/`    | the pages, each with the panels and forms only it shows        |
| `features/` | the parts several pages share                                  |
| `api/`      | the backend: sign-in, read models, commands, and the mock      |
| `domain/`   | the words and times the pages show                             |
| `ui/`       | the components every page is built of, by family               |

- Imports go one way: `app`, then `pages`, then `features`, then `api`,
  `domain`, and `ui`. The last three do not import each other.
- A page never imports another page. What two pages show goes to `features/`.

## Components and hooks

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
- Modules without React, such as `domain/` and most of `api/`, export named
  objects, as the `typescript-style` skill says.

## Forms

- The page of a form describes it whole, in a `*-model.ts` file next to the
  form: the type of its values, and a `FormModel` with the first value and the
  validators of every field. Forms do not share models or fields of a form.
- `features/validation/` has the mechanism and nothing about a certain form:
  `useForm` keeps the values and checks them by the model, and `Validators`
  holds the rules that several forms use. A rule of one form is a plain
  function in its model.
- A form binds the components of `ui/form/` to `form.fields`: the `value`, the
  `error`, and `change` of each field.
- Sending is separate from the form. The page builds the command from the
  values, and `useSubmission` sends it.

## Words on a page

These rules are for the texts a person reads on a page. The `write-docs` skill
is for docs, so "you" is fine here.

- A message says in plain words what happened, in one short sentence: "You
  already have a request for Design library waiting for a manager." It never
  opens with "Rejected." or another word of the system.
- It is true to the rule behind it. It names the fact, such as the access and
  its end, and does not guess between causes.
- A link follows when there is something to open.
- The button that sent a command is disabled and shows a spinner until the
  outcome comes. No text describes the stages of the sending. A notice shows
  only for a failure or a late outcome.
- The error of a field stands under the field, in the words of the form and not
  of the server.
- The parts of a line are joined by a comma, a word, or spacing, and never by a
  middle dot.

## Tests

The tests of `packages/web` use React Testing Library, and need no PostgreSQL.
The layout of the files, the `given/` folders, and the names follow the
`write-tests` skill.

- A test finds what it acts on as a person does, by role, label, or text, and
  never by a class name.
- A page or a side panel is opened through the real routes, with `openAtMock`
  of `test/app/given/workspace.tsx`, over the mock of the Access Desk API. What
  the mock has no records for is opened with `openOver`, over a server the test
  scripts.
- A hook that reads or sends data gets a `ScriptedServer` of
  `test/given/scripted-server.tsx`, whose every answer the test makes. The
  sign-in routes are answered by `answerRoutes` of `test/given/scripted-api.ts`.
- `settle` makes a change and waits until the page has taken it in. What a
  server's work brings later is awaited with `findBy…` or `waitFor`.
- Words, dates, and rules without React are tested alone, as plain functions.
