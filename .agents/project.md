# Project

This document describes how the repository is physically organized and how to work
in it. For the domain and architecture see `references/architecture.md`;
for the Spine TS API contract see `references/spine-ts.md`.

## What it is

A demo-sized access request & approval application built with production-shaped
architecture on **Spine TS** (event-sourced, CQRS, bounded contexts).
Runtime baseline: **Node ≥ 24, pnpm 11.9, strict TypeScript, ESM**.

## Bounded contexts

Three contexts (`references/architecture.md`):

| Context    | Keeps                                                                                                                                       | Tenancy                  |
| ---------- |---------------------------------------------------------------------------------------------------------------------------------------------| ------------------------ |
| Identity   | People, the accounts they sign in with, their email addresses, and the organization each belongs to | Global / single-tenant   |
| Resources  | Organizations, membership, resources, policy, managers, requests, approvals, grants, extensions, revocation, audit projections | Org-scoped (multitenant) |
| Tenants    | The tenants of the organizations | Global / single-tenant   |

The Resources bounded context covers the whole request-and-approval domain.
What earlier drafts split into separate Access and Audit contexts is now internal to
Resources; the request-and-approval process reads Resources' read models
directly rather than mirroring them.

**Organization = tenant:** every tenant-scoped message carries one `OrganizationId`
as the `TenantId`. The application administrator registers the tenant first,
with `RegisterTenant` of the Tenants bounded context, and the server rejects
requests in a tenant it does not know. `CreateOrganization` is then sent in
that tenant.

## Workspace layout

Each context is **two packages** under `packages/<context>/`:

```text
packages/
  identity/    { model, server }      # global / single-tenant
  resources/   { model, server }
  tenants/     { model, server }      # global / single-tenant
  app/                                # composition root: the servers, the type catalog, organization setup, gateway
  web/                                # React + Vite browser client: sign-in and the pages of a member
  testing/                            # what the tests of every package share
```

- **`<context>/model`** — `@access-desk/<context>-model`, `spine-proto.json` `mode: "model"`.
  Canonical `.proto` under `proto/accessdesk/<context>/` plus the generated
  `ProtoModule`; pure wire contracts, no behavior. Each context subdivides its
  protos into per-area folders, each a separate sub-package. The Identity
  bounded context has `person/` and `membership/`, and the Resources bounded
  context has `organization/` (with `organization/import/`), `resource/`,
  `access/request/`, `access/grant/`, and `audit/`. Shared `identifiers.proto`
  and `values.proto` stay at the top level, with a file for each foreign system
  the context reads, such as `google_workspace.proto`; filename conventions are
  in the `protobuf-style` skill.
- **`<context>/server`** — `@access-desk/<context>-server`, `spine-proto.json`
  `mode: "application"`. Its `src/` and `test/` directories mirror the model's
  domain folders; only the context factory, public index, and context-wide test
  helpers remain at their roots. It holds decorated handlers (aggregates,
  projections, process managers, and standalone handlers, such as the reading
  of the outside system an organization is imported from), the adapters of
  outside systems behind ports, such as `GoogleWorkspaceReader`, its
  `create<Context>Context()` factory, and BlackBox tests. It is an _application_ package because
  `spine-proto handlers` discovers decorated classes only in the package that runs it.
  The factory's module imports the generated `spine-bootstrap.js` first, so the
  context finds its handlers.
- **`app`** — `@access-desk/app`, `mode: "application"`. Its build links each
  of its programs into `dist/linked/` with `spine-proto build`, together with
  the catalog of the types of **all three** context models. It runs as three
  servers: `src/server/` is the application server. It hosts the contexts in
  worker processes behind a coordinator, and provisions each tenant the Tenants
  bounded context registers;
  `src/delivery/` is the delivery server, which keeps the messages until a
  worker handles them;
  `src/gateway/` is the browser-facing gateway
  (sign-in, sessions, authorization), which reaches the server over the
  network. The gateway endpoints live in `src/gateway/routes/`, and
  are only for signing in, the session, and the access to a Google
  Workspace; everything else passes through as Spine requests judged by
  `src/gateway/policy.ts`. A command, query, or subscription the browser may
  send needs a rule there, a row in "What passes through" of
  `packages/app/README.md`, and a gateway test.
  `pnpm --dir packages/app run delivery`, `run server`, and `run gateway`
  start each.
  Every server and script is configured in one `.env` in the repository root.
- **`web`** — `@access-desk/web`, the React/Vite client: `react-router`
  pages in `src/pages/`, the parts several pages share in `src/features/`,
  such as the session and the records of a signed-in member, the components
  they are built of in `src/ui/`, the routes and the frame of the pages in
  `src/app/`, the words of the domain in `src/domain/`, and calls to the
  application in `src/api/`. Read models are read and kept up to date by
  `src/api/views/`, and commands are sent and their outcomes followed by
  `src/api/commands/`, both through `@spine-event-engine/client-react`. The
  imports go one way: `app`, then `pages`, then `features`, then `api`,
  `domain`, and `ui`, which do not import each other. A page never imports
  another page: what two pages show goes to `src/features/`. Components and hooks are plain
  exported functions, as the `web-client` skill says.
  As it opens, it reads where it calls the application from `/config.json`,
  which its server gives. The development server gives its own address and
  passes the calls on to the gateway. Served as in production, `/config.json`
  gives `ACCESS_DESK_API_HOST` and `_PORT`. In the `standalone` mode, the page
  reads no `/config.json` and runs the mock of `src/api/mock/` instead: the
  sign-in routes, and the Spine services behind an in-page Connect transport.
  The mock signs in one made-up member, and its records are the JSON files of
  `src/api/mock/records/`.

**Dependency rule:** a `server` may depend on another context's `model` (wire
contracts) but **never** on another context's `server` (behavior). The contexts
exchange no events. The Resources bounded context asks the Identity bounded
context to claim the person an organization registers as a member. It sends the
command through a client of the application server, which `app` gives it. The
Identity bounded context depends on no other context.

## The Spine Proto pipeline

Generation is dependency-first and reproducible from scripts (never hand-edited):

1. `generate:models` — each `model` runs `spine-proto generate` → its `ProtoModule` + `spine-proto-manifest.json`.
2. `generate:contexts` — each `server` runs `spine-proto handlers` (its handler
   registry, discovered from that package's `src`).

`pnpm run generate` runs both in order. The build of `app` then runs
`spine-proto build` for each program, which writes the catalog of every type to
`application-generated/` and links it into the program. Generated output lives
in each package's `generated/` and `application-generated/` (git-ignored) plus
the committed `spine-proto-manifest.json`.

## Commands (root `package.json`)

- `pnpm install`
- `pnpm run generate` — the pipeline above.
- `pnpm run build` — `pnpm -r run build`: each context generates and then runs
  `tsc -b`, `app` runs `tsc -b` and links its programs, and `web` runs `tsc`
  and `vite build`. `testing` has no build.
- `pnpm run typecheck` — each package's own typecheck.
- `pnpm run lint` — each package's ESLint, type-aware: `src` and `test` for
  the context servers, `app`, and `web`, `src` alone for the other packages.
- `pnpm run test` — builds, then a single central `vitest run` from the root,
  with every test in throwaway PostgreSQL databases made on the server of
  `ACCESS_DESK_DATABASE_HOST` and the rest. Needs the database server running.
- `pnpm run check` — build → typecheck → typecheck:tests → lint, without the tests.
- `pnpm run verify` — `check`, then `test`. **This is the gate.**
- `pnpm run postgres:start` / `postgres:stop` / `postgres:delete` — the
  development PostgreSQL server in Docker (the `postgres` service of
  `deploy/compose.yaml`), configured from the root `.env`. Each time it
  starts, a `post_start` hook makes `accessdesk_server` and
  `accessdesk_gateway` if they are missing, with
  `deploy/postgres/initdb/01-databases.sh`. `delete` also
  deletes its data.
- `pnpm run containers:start` / `containers:stop` / `containers:delete` — the
  whole application laid out as in production, as `deploy/README.md`
  describes. `delete` removes the containers and keeps the databases.
- `pnpm --dir packages/web run dev` — the web client's development server, over
  HTTPS with the certificate `pnpm --dir packages/web run cert` makes.
- `pnpm --dir packages/web run dev:standalone` — the web client over HTTP with
  the mock of the backend in the page, without PostgreSQL or the servers.
- `pnpm --dir packages/app run session-key` — prints a new key for
  `ACCESS_DESK_SESSION_KEY`.
- `pnpm run format` / `format:check`.

> After changing a `model` package's contracts, `tsc -b` (incremental) will **not**
> recompile dependent packages that consume it through `node_modules` — `verify`
> can go green against stale types. Force-rebuild the dependents (`tsc -b --force`,
> or delete `dist/` + `*.tsbuildinfo`) before trusting it. See
> `references/development.md`.

## Testing model

- BlackBox tests (`@spine-event-engine/testing`) exercise one built context through a
  local server and the public client. They live under the matching domain path in
  `packages/<ctx>/server/test/`.
- The `app` tests, in `packages/app/test/`, run the application server and the
  gateway together: settings, storage, sign-in, sessions, authorization, and
  subscriptions through a real gateway. They run the contexts in the test's
  process; only `test/server/application-server.test.ts` runs a coordinator,
  two worker processes, and a delivery server, as in production.
- **Every BlackBox and `app` test keeps its data in PostgreSQL**, on the server
  `.env` names, as the application does. The `@access-desk/testing` package (`packages/testing`, TypeScript the tests import
  as it is, with no build) gives every BlackBox, server, and gateway
  separate storage (`@access-desk/testing/storage`) and deletes it afterwards.
  That is a new database for each, and for a multitenant context one
  shared database and one for each tenant, which must be listed up front. The
  application's server tests open the storage the way the server does, through
  `Storage.openServer`, and register the tenants of the organizations they
  work in (`acme` and `globex`) in the server's tenant index. A test creates
  each organization's database first, as an application administrator does.
- **Each test builds its own application.** A BlackBox builds one over the
  test's storage and closes it with the storage; the server tests build
  theirs through `AccessDesk.assemble`. A BlackBox does not give out its
  context, so a test that posts an event as the context records one uses
  `builtResources`.
- A process that reads a projection, such as the duplicate check of an access
  request, sees what the projection shows so far. A test waits for the view it
  depends on (`approveAndAwait` waits until a request shows approved) before its
  next command.
- **They import the context from compiled `dist/`** (`await import("../dist/src/index.js")`)
  because vitest cannot execute Spine's standard decorators from raw TypeScript source.
- The `web` tests, in `packages/web/test/`, show the components and pages with
  React Testing Library in a browser page jsdom stands in for, over the mock of
  the backend or a server the test scripts. They need no PostgreSQL.
  `test/given/browser.ts` adds to jsdom what the pages use and it lacks.
- The **root `vitest.config.ts`** is the only vitest config: it includes all packages'
  `test/**` in two projects, `server` in Node and `web` in jsdom, and externalizes `dist` (`server.deps.external`) so the handler registry's
  classes keep the same identity as the classes the context registers (otherwise the
  registry lookup fails with "missing metadata").
- **The tests get the type catalog through a hook.** The compiled packages
  import no catalog, so `vitest.config.ts` loads
  `packages/testing/src/application-proto.ts` with `--import`. It points the
  framework at the catalog the build of `app` writes, for the tests and the
  worker processes they start. Without it every command fails validation.
- Pass `BlackBox.from` the context's builder, and `{ storageFactory }`; a
  multitenant one also `{ tenant }`. Assert the immediate
  command ack directly and use `box.eventually(...)` only for async read-side visibility.
- **Time comes from Spine's `Time`.** Every Resources decision that depends on
  the current time reads `Time.currentTime()` from
  `@spine-event-engine/core/time`. Time-dependent tests pass a `ManualClock`
  (`test/given/manual-clock.ts`, a `TimeProvider`) to `resourcesBlackBox(clock)`,
  which installs it with `Time.setProvider` until the boxes are closed, and move
  it forward instead of sleeping. The framework reads the same `Time` for
  signal timestamps and delivery leases, so a test moves the clock before it
  starts watching events. A jump of more than about thirty seconds while
  events are watched stops their delivery.

## Dependencies

- One exact Spine family, pinned in `package.json`, with the
  `@bufbuild/protobuf` it selects. PostgreSQL storage is
  `@spine-event-engine/storage-postgres`, which brings `pg 8.23.0`; the gateway
  and the tests use the same `pg`. Never invent an API. Keep the whole family on one
  version; upgrade it together in a dedicated task.

## Conventions

**Documentation is domain-only.** Proto message and field comments state the
business meaning in plain language. They do not describe handlers, routing,
storage, queries, generated code, or other implementation mechanics. Keep them
short; see the `protobuf-style` skill. The wording of every text, TSDoc,
READMEs, references, commit messages, and PR text included, follows the
`write-docs` skill; TypeScript follows the `typescript-style` skill,
and the web client also the `web-client` skill.

Message-copying rules live in the `spine-handlers` skill and
`references/spine-ts.md`.
