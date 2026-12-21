# Spine TS Application Reference

## Source of truth

Access Desk consumes published Spine TS npm packages.

Use one exact compatible family. Do not use unqualified npm versions or mix
snapshots. Before relying on an API, inspect in this order:

1. the exact installed package's declarations, README, generated metadata, and
   runnable examples;
2. the matching local `spine-ts` checkout at the same snapshot/commit, using
   its references and examples.

If neither source establishes an API, treat it as a blocker; do not infer a call
from another Spine language, an older snapshot, or memory.

The most useful `spine-ts` sources are:

- `docs/USER_GUIDE.md`
- `docs/STORAGE_LAYOUT.md`
- `packages/proto/{README.md,REFERENCE.md}`
- `packages/proto-tools/{README.md,REFERENCE.md}`
- `packages/core/{README.md,REFERENCE.md}`
- `packages/server/{README.md,REFERENCE.md}`
- `packages/storage-postgres/{README.md,REFERENCE.md}`
- `packages/auth/{README.md,REFERENCE.md}`
- `packages/delivery-client/{README.md,REFERENCE.md}`
- `packages/delivery-server/{README.md,REFERENCE.md}`
- `packages/client-web/{README.md,REFERENCE.md}`
- `packages/client-react/{README.md,REFERENCE.md}`
- `packages/testing/{README.md,REFERENCE.md}`

Do not copy `workspace:*` dependencies from examples. Replace them with exact
published versions.

## Expected packages

Use only packages required by the implemented slice. The anticipated family is:

| Responsibility                               | Package                                                                      |
| -------------------------------------------- | ---------------------------------------------------------------------------- |
| Bounded contexts, entities, handlers, server | `@spine-event-engine/server`                                                 |
| Spine Proto contracts/options                | `@spine-event-engine/proto`                                                  |
| Model and handler generation                 | `@spine-event-engine/proto-tools`                                            |
| Type catalog, type names, `Any` helpers      | `@spine-event-engine/core`                                                   |
| Common storage contract                      | `@spine-event-engine/storage`                                                |
| PostgreSQL adapter                           | `@spine-event-engine/storage-postgres`                                       |
| Delivery server and its client               | `@spine-event-engine/delivery-server`, `@spine-event-engine/delivery-client` |
| Gateway authentication primitives            | `@spine-event-engine/auth`                                                   |
| Same-server command client                   | `@spine-event-engine/client-node`                                            |
| Browser client                               | `@spine-event-engine/client-web`                                             |
| React hooks/provider                         | `@spine-event-engine/client-react`                                           |
| Black-box tests                              | `@spine-event-engine/testing`                                                |

Application model and runtime code also use the exact compatible
`@bufbuild/protobuf` family the Spine packages select. Verify peer/dependency
requirements rather than guessing versions.

## Workspace and model structure

Use a pnpm workspace with independently buildable context model packages. A
reasonable starting shape is:

```text
packages/
  identity/{model,server}/
  resources/{model,server}/
  app/
  web/
```

Each bounded context is two packages. Its `model` package keeps canonical
`.proto` sources and an authored `spine-proto.json` in `mode: "model"`. Its
`server` package holds the decorated handlers and the `BoundedContext` factory
and is in `mode: "application"`, because `spine-proto handlers` discovers
decorated classes only in the package that runs it; each context therefore
generates a handler registry of its own. The top-level `app` package is also
`mode: "application"`: it assembles the servers, and `spine-proto build`
links each of its programs with the catalog of every type. The accompanying
`spine-proto-manifest.json` is generated output, not an authored file; commit
it if the examples do, but never hand-edit it.

Generate dependencies first. From each affected `mode: "model"` package, in
dependency order, run generation from that package's working directory:

```sh
(cd packages/resources/model && spine-proto generate)
```

After the required model manifests exist, generate each affected context's
handlers from its `server` package, then link each program of the `app`
package from its compiled entry:

```sh
(cd packages/resources/server && spine-proto handlers)
(cd packages/app && spine-proto build src/server/main.ts dist/linked/server.js)
```

Re-run generation in dependency order after a change: a model's `generate` after
its `.proto` or `spine-proto.json` changes; the affected `server`'s `handlers`
after any model manifest change or a change of its decorated handlers; the
`app`'s `spine-proto build` after any of them. Repository pnpm scripts should
expose this sequence. Generated sources, manifests, registries, declarations,
and build output are never hand-edited.

**Type catalog.** The framework finds every message type in one catalog,
`KnownTypes`, which `@spine-event-engine/core` imports as
`#spine-application-proto`. `spine-proto build` writes the catalog of the
application to `application-generated/` and links it into the program; it
checks the handler declarations, but not the TypeScript types, so `tsc -b`
runs first. Code that runs without it, such as a test of compiled packages,
fails at the first lookup of a type, and validation then fails every command.
Such code maps `#spine-application-proto` to the catalog itself, with a
`registerHooks` module loaded through `--import`.

**Entity visibility.** The state of every entity is public: clients query and
subscribe to it, and another context subscribes to its updates.
`option (internal_type) = true;` on the state message, or `(internal_all)` on
its file, keeps it inside its context. A client's read of an internal state is
rejected; a handler's `this.select()` inside the context still reads it.
`(entity).visibility` is ignored, and the generation warns about each use.

`handlers` also writes `generated/spine-bootstrap.ts`, which registers the
handler metadata of the package's decorated classes. The module that builds a
context imports it first, `import "../generated/spine-bootstrap.js"`, so `add()`
finds the metadata of each class.

For one model to import another's `.proto`, such as the model of the Resources
bounded context using `PersonId` from the Identity bounded context, add the producer package to the consumer model's `spine-proto.json`
`dependencies` **and** to its `package.json` `dependencies`, then `pnpm install`;
declare transitive proto deps too. Reference cross-package types by full proto path
(`accessdesk.identity.PersonId`). Spine value types are imported the same way:
`import "spine/net/email_address.proto";` gives `spine.net.EmailAddress`, whose
schema `EmailAddressSchema` comes from `@spine-event-engine/proto`.
Authored helper TS (e.g. enum-option accessors) lives in a model's `src/`; add
`src/**/*.ts` to that package's tsconfig `include` and an `exports` subpath.

Keep the entity identifier as the first field of command and entity state when
the default target is correct. Use exact routing only when the first-field route
is not the domain target. Put query/sort `(column)` options only on fields
actually used by application queries.

Validation failures and domain rejections are different. Define generated
rejections for valid commands that violate business rules and let the framework
roll back the transition. Do not implement business rejection as arbitrary
transport exceptions. **A business rejection acks `ok`, not `error`** — command
delivery is deferred through the entity inbox, so a thrown generated rejection
fires asynchronously and never reaches the post outcome. Validation errors ack
`error` synchronously; business rejections do not. A validation rule sees
one message alone, so it cannot compare a command with the state of the entity
that handles it. `(validate)` skips a nested message equal to its default, so
the rules of that message, such as `(min)` on its fields, do not run for it.
Only `(required)` on the field refuses such a message.

**Declare every rejection a command handler may throw with `@Throws(Companion)`**
— the generated rejection companion, e.g. `@Throws(ResourceNameAlreadyUsed)`, on
the `@Assign`/`@Command` method. The runtime rejects an _undeclared_ thrown
rejection, so a handler's `@Throws` must list all of them. A declared rejection
becomes a first-class produced signal, so a client can **subscribe to the
rejection type directly**. Prove a rejection in BlackBox by subscribing to its type,
posting the offending command (which still acks `ok`), and asserting the rejection
is delivered. (`box.assertEvents()` does not include rejection events; subscribe.)

## Bounded contexts and handlers

Choose `BoundedContext.singleTenant()` or `.multiTenant()` explicitly. Access
Desk uses single-tenant Identity and Tenants bounded contexts and a
multitenant Resources bounded context.

Use generated handler metadata with bare `@Assign`, `@Command`, `@React`, and
`@Subscribe` decorators. Aggregates protect one consistency boundary;
Projections build query-side state; Process Managers coordinate domestic
multi-entity workflows. Application handlers return generated messages and do
not open or commit storage transactions manually.

**Decorator contract** (the first parameter is the trigger signal; the return
type is what the handler produces). Choosing wrongly costs real time, so pick
from this table rather than guessing:

| Decorator    | Trigger → produces             | Valid on      | The semantic that bites                                                                                |
| ------------ | ------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------ |
| `@Assign`    | command → event(s)             | Aggregate, PM | **Only `@Assign` makes a command postable** (adds it to `acceptedCommandTypes`); must return ≥1 event. |
| `@Command`   | event **or** command → command | PM            | Command **reaction / substitution**. Does **not** register its trigger as a postable command.          |
| `@React`     | event → event(s)               | PM            | Domestic event reactor (produces events, never commands).                                              |
| `@Subscribe` | event → `void` (mutates state) | Projection    | Read-model update; takes the event from its own context and from every other context.                  |

**Handler return types.** A handler declares what it produces with
ordinary TypeScript types, resolved by `spine-proto handlers` to generated
schemas: one message (`TaskCreated`), a union (`CreateAccessGrant |
ExtendAccessGrant`), an array (`Foo[]`, `(A | B)[]`, `readonly Foo[]`), a tuple
(`[A, B]`, `readonly [A, B?]`, named entries), an alias whose alternatives are
generated types, and `Promise<…>` of any of these. The decorator limits them:

- `@Assign` returns events, and must return at least one on success. When the
  command cannot proceed, throw: a declared rejection only when the rejection has
  business meaning and can really happen (a manager revoking access that has
  already ended); a plain `Error` when only a wrongly written handler could
  cause it (a server-only command arriving in a state its issuer never sends it
  in). Rejections are domain facts; programming errors are not.
- `@Command` reacting to an event or rejection, and `@React`, may also return
  `undefined` (or an empty typed array) to produce nothing; entity state
  changes are still saved.
- `@Subscribe` returns only `void`.

Entities take two type parameters — `Aggregate<Id, typeof StateSchema>` — as
the framework manages the version. A generated `ts_type` message interface
(`generated/interfaces/…`) is **not** accepted as a return type, and neither is
a local type alias. Name its member commands as a union in the signature, with a
compile-time check that the union matches the interface's members.

**`this.state` is the state before the handler's transaction.** Inside an
`@Assign`, `this.update(...)` changes only the draft; `this.state` keeps
returning the state before the command until the transaction commits. Build an
event from the command's values, or from values captured before the update —
never from `this.state` fields the same handler just set. An event built from
the old, empty state fails validation at commit, and the command is dropped
after acking `ok`.

Entity inbox replay uses the normal handler path, so effects must be replay-safe.
Process Manager outputs must not be the only irreplaceable source of a critical
public fact.

**Async handlers and read-side reads from a Process Manager.** A handler may be
`async` and return `Promise<Event>`; the runtime awaits it and the generator
accepts the async form. From inside a Process Manager handler, read a projection
with the protected `this.select(query)`, given a generated query such as
`ResourceCatalogItemQuery.create().byId(id).build()`, then the async `read()`,
which returns an array. It is bound only during the handler, uses that signal's
actor and tenant, is read-only, and is eventually consistent — a best-effort
cross-entity check, not a lock.

**Entity queries.** The same rules hold for a client, a handler, and a direct
`Stand` query. A query without `limit()` returns every match; `limit()` needs
`orderBy`, which takes a generated column, such as
`AuditEntryQueryColumns.when`, and `Ordering.ascending` or `Ordering.descending`.
A query returns only states neither archived nor deleted, unless it selects by
id or names `archived` or `deleted`: then it returns the archived and deleted
ones too, and `.deleted().is(false)` keeps them out. The database applies the
filters, the order, and the limit; a query with no order returns its states in
no particular order.

**Default event routing** targets by the event's `producerId` first (when it is
type-compatible with the consuming entity's id field), then falls back to the
event's first field. Custom routing is `.add(EntityClass, { eventRouting })` with
`EventRouting.create<Id>().route(Schema, (event) => [id, …])`. Custom
`commandRouting` (`.add(EntityClass, { commandRouting })` with
`CommandRouting.create<Id>().route(Schema, (command) => id)`) works the same way
and is needed when a command's target-entity id is **not** its first field.

**Message references and copying (`clone`).** protobuf-es never deep-copies a
nested message: both `create(Schema, { field: msg })` and `draft.field = msg`
store the _same_ reference as `msg`, and inbound signals (`this.id`, an event's or
command's fields) are framework-owned and must be treated as read-only.
`clone(schema, msg)` (from `@bufbuild/protobuf`) is the only call that yields an
independent copy. The decision is one question: _will this borrowed sub-message be
mutated in place after I attach it?_

- **No clone** when the value is read-only or emitted-then-forgotten: a command or
  event routing callback returning an id (`route(Schema, (c) => [c.orgId])` — the
  framework only reads it to compute the target key), a field read or comparison,
  producing an event/command with `create(...)` (the message is serialized and
  emitted, never mutated), or a one-shot `this.update` assignment
  (`draft.id = event.id ?? this.id`) that is assigned and then returned.
- **Clone** (or rebuild with `create`) only before you _mutate a borrowed
  sub-message in place_ — e.g. keeping an inbound `event.policy` in entity state
  and later bumping a field on it, or assigning a borrowed message into a `draft`
  and then mutating that same object. The clone severs the shared reference so the
  in-place edit cannot corrupt the inbound signal or committed state.

Prefer constructing fresh messages with `create(...)` over mutating borrowed ones;
do that consistently and `clone` is almost never needed. Copies of one-field id
messages are cheap — the choice is about correctness and clarity, not performance.
Note: `!` non-null assertions on optional proto fields fail lint
(`no-non-null-assertion`); guard with `=== undefined` instead, which also handles
the field-absent case the assertion silently ignores.

**Diagnosing a swallowed command error.** A failed post that is neither a
validation nor a transition error surfaces as a generic
`{ type: "COMMAND_POST_ERROR", message: "Command post failed." }` with the real
error and stack discarded (`ServiceValues.commandPostError` fallback). To see the
true cause, temporarily log in the `catch` of `#post` in
`@spine-event-engine/server/dist/services/spine-services.js` (revert after) — do
not commit or leave `node_modules` edits.

A process manager's `@React` or `@Command` handler updates state like any other
handler, so the state must pass its `(required)` checks afterwards. A process
that was never started by its entry command cannot react to a later fact when
its required fields are still empty. Test such reactions by running the process
from its entry command.

**What an event's context holds.** A `@Subscribe` handler or an event
route that takes two arguments also receives the `EventContext`. It holds:

- `timestamp`: when the event was recorded;
- `producerId` and `version`: the entity that recorded the event, and how
  many times that entity had changed before. All events from one handler call
  share the version. A new entity starts at `0`;
- `origin.pastMessage`: what caused the event. That is the ID of the command
  or event that led to it, and the `actorContext` of whoever sent the first
  command in the chain. The actor stays the same through the commands a
  process sends and the events it reacts to.

An event posted with a `BlackBox` scope's `postEvent` has no producer and no
version, and its origin is `importContext`.

**Asynchronous command handler.** A class extending `AsyncCommandHandler`
handles a command in an `async` `@Assign` method and is added with
`addAssignee(new Handler(...))`. It is no entity: it has no state, no Inbox,
and no shard. The command bus checks the tenant, starts the method, and
returns at once; the method runs in the process the command was posted in.
Its events or declared rejection carry the context of the command. Closing
the context waits for the method. A method cut short by a stopped process is
lost: nothing records it, and nothing runs it again.

## Events of other contexts

Every receptor takes a matching event from its own context and from every
other context of the Application: `@Subscribe`, `@React`, and `@Command` on
an event. An event of another context has `EventContext.external` set. A
receiver whose `takesEventsOfOtherContexts()` returns `false` takes only the
events of its own context. A `@Subscribe` on the state of another context's
entity takes the updates of that state; for an internal state the
Application fails to build. Commands never pass between contexts, while a
process manager's `this.select` reads a projection of any context of the same
server.

Each context has an integration broker:

- it sends another context only the event types that context asked for;
- the receiving context checks the tenant, stores the event, and delivers it
  through its own Inbox;
- an event from another context is not sent on, and does not reach client
  subscriptions;
- the transport is in memory, inside one process. `publish()` returns once
  the event is queued, and nothing retries, replays, or keeps it, so a
  process that stops before the receiving context stores the event loses it.
  The failures of receivers come out when the Application closes.

A context takes an event of another context only if both are single-tenant or
both are multitenant. Any other event is skipped without a log entry.
`ThirdPartyContext.singleTenant(name)` and `.multiTenant(name)`, added to the
Application, emit events once the Application is built. The single-tenant one
emits an event with no tenant, and the multitenant one with the tenant of the
actor given to `emittedEvent`. Only they reach a context of the other kind. The receiving
context's routing reads the tenant from `EventContext.origin`
(`importContext`).

## Protobuf Any

Pack and unpack `Any` with `AnyPacker`: `pack` takes a generated message
schema; `unpack` and `tryUnpack` find the type in the type catalog, or check
the schema they are given. `tryUnpack` returns nothing for another type,
`unpack` throws.

**Type names.** The full Protobuf name alone identifies a message type, such
as `accessdesk.resources.OrganizationView`; the prefix of a type URL counts for
nothing. A generated schema gives its name as `typeName`.
`AnyPacker.typeName(any)` reads the name of a packed message, and
`AnyPacker.typeNameFrom(value)` reads it from a field that holds a name or a
type URL, such as `MessageId.type_name`. The type catalog, query and
subscription targets, the gateway's `authorize`, and `DeliveryStrategy` all
take full names.

**Reading Protobuf enum custom options** (the "enum with `EnumValueOptions`
extension" pattern): `getOption` from `@bufbuild/protobuf`,
`getOption(EnumSchema.values.find((v) => v.number === n), extension)`. Comparing
`v.number` (plain number) to an enum member trips
`@typescript-eslint/no-unsafe-enum-comparison`; assign the member to a `number`
local first. Pick an extension field number outside Spine's `73800`–`73971`
block (Spine leaves `EnumValueOptions` free).

## Application and server environment

- **Environment.** `ServerEnvironment.newBuilder()`, configured through
  `under(type, callback)`, takes its settings through `use({ ... })` in a
  synchronous callback. The Production profile applies when `NODE_ENV` is
  `production`, Local otherwise.
- **Application.** `Application.newBuilder()` takes the environment, the
  tenant index, and context builders, made by
  `BoundedContext.singleTenant(name)` or `.multiTenant(name)`; it builds the
  contexts itself. `application.contexts()` lists them in the order added.
- **Closing.** `application.close()` closes the contexts, the tenant index,
  and the environment, which closes its storage and Delivery. Close the
  servers first. After a failed build, `builder.close()` releases what the
  build opened, and the environment and tenant index are the caller's to
  close.
- **Server.** `Server.atPort(port, options)` serves the Application given
  with `setApplication`, once `start()` resolves. Closing the server closes
  its `resources` and leaves the Application open; `run()` also closes the
  Application on `SIGINT` or `SIGTERM`.
- **Tests.** `BlackBox.from(builder, { tenant, storageFactory })` builds its
  own Application, keeps the tenant, and closes everything with the box. It
  does not give out the built context.
- **One Delivery for all contexts.** By default, all messages of all contexts
  go through one shard, one after another. A handler that waits for another
  context of the same process waits forever, since that context's messages
  queue behind it. A `deliveryStrategy` that gives each context a separate
  shard avoids it.
- **Tenant index.** One per Application, for all its multitenant contexts.
  `PersistentTenantIndex.create({ storageFactory, group })`, given with
  `setTenantIndex`, keeps the tenants in a group of their own, so on
  PostgreSQL they outlast a restart. Spine never calls `keep()` itself. A
  multitenant context checks the tenant once for each command, event, query,
  read, or subscription that comes in, and refuses one in a tenant the index
  does not keep as `TENANT_UNKNOWN`. What follows from it in the same context
  reuses that check: the events of a command, the updates of projections,
  and the reads of a query. An event that comes from another context through
  the broker is checked again. `contains()` reads the storage each
  time, so a tenant another process keeps is admitted at once. A query in a
  tenant the index does not keep fails with gRPC code 5, not found. While the
  Application is built, each multitenant context reads the index page by page
  and creates the tables of every tenant, so the index must be readable
  before the build.
- **Record tables.** On PostgreSQL, the records of a `StorageGroup` go to a
  table named `<group>_<record type>`, and the states of an entity to a table
  named after the full name of its state type. A group named after a package
  can therefore take the table of an entity of that package.
- **Tenant storage.** Spine creates no database. It creates a tenant's tables
  when the first message of the tenant arrives, or at once with
  `application.createStorageStructures(tenantId)`.
- **Restart.** With local delivery, the Inbox is kept in the shared
  database, with the tenant inside each message, and a message accepted
  before a restart is delivered after it. Subscriptions are different: a
  restart breaks the stream of updates whichever registry keeps them, and the
  client has to subscribe again.

## Worker processes and the delivery server

- **Managed replicas.** `ManagedServerApplication.run(options)` starts a
  coordinator and `processCount` workers. Each worker runs the same
  `moduleUrl` and calls `createServer`; the framework marks it with
  `SPINE_MANAGED_SERVER_CHILD=true`, and closes the Application it builds
  there once its server stops. `run` takes `SIGINT` and `SIGTERM`;
  `ManagedServerApplication.start` leaves them, and the caller closes the
  handle.
- **Routes.** Neither the coordinator nor a worker's `Server` takes routes of
  the application. The gateway's `BrowserServer` does, through `authRoutes`.
- **Coordinator.** It passes a command or a query to one ready worker, and a
  subscription to every ready worker. It replaces a worker that exits.
- **Subscriptions.** A worker's contexts must keep subscriptions in an
  `InMemorySubscriptionRegistry`; a worker with any other registry does not
  start.
- **Remote delivery.** `RemoteDelivery.connectTo({ endpoint, notifications })`,
  from `@spine-event-engine/delivery-client`, as the `delivery` setting of the
  environment. A post returns once the delivery server has the message.
- **Several shards at once.** A process delivers several shards at once, and
  keeps each until no message is left there. `maxConcurrentDeliveries` of the
  `"delivery-server"` notifications limits how many; with no limit, a process
  takes every shard it hears of. A process at its limit skips the notice of
  another shard.
- **Work notices.** The delivery server tells every process of a free shard
  with messages: when the process connects, when a message arrives in a free
  shard, when a shard is released with messages left, and again every
  `workReminderSeconds`, ten by default. A message that arrives in a held
  shard brings no notice. A process that releases a shard looks in its Inbox
  for messages it can deliver, and takes the shard again if it finds any. So
  a message that arrives while the process finishes the shard does not wait
  for the repeated notice.
- **A held shard stays held.** A process keeps a shard from pickup to
  release. A shard of a process that stopped stays held until
  `ReleaseSessions`, `DeliveryClient.releaseExpired`, or a restart of the
  delivery server. `processingTimeoutSeconds` lets another process take a
  shard over once it was held that long, but the delivery server sends no
  notice of a held shard, so no process tries. Its default is 0, takeover
  off.
- **Shard strategy.** Every process that shares the delivery server must use
  the same `deliveryStrategy`, and it must not change while messages wait.
  `shardFor(targetId, targetType)` takes the packed ID of the receiver and
  the full name of its state type. `UniformAcrossAllShards` picks the shard
  from both.
- **Delivery server.** `DeliveryServer` from
  `@spine-event-engine/delivery-server` keeps everything in memory only:
  messages that wait are lost when it stops. It sets no limit on the messages
  it keeps, so only the memory of the process bounds them.

## PostgreSQL

- **Shared and tenant databases.** `setOptions({ url })` names the shared
  database. It keeps every single-tenant context, the subscription registry
  unless a context keeps it in memory, and the Inbox and the delivery shards
  unless a delivery server keeps them. Each tenant of a multitenant context
  keeps its entities and events in a separate database, which
  `setTenantOptions` or `setTenantResolver` names.
- **Tenant databases.** `setTenantOptions` and `setTenantResolver` only say
  in which database a tenant's data is kept. They do not register tenants:
  only the `tenantIndex` decides which tenants are accepted.
- **Connections.** Building the factory opens no connection, and neither does
  creating storage. `checkConnection()` checks the shared database.
  `close()` is async.
- **Schema.** Spine creates its tables, with their primary keys and the
  indexes its own records declare. The databases must exist already.
- **Pools.** One per database, ten connections by default. Spine's pools do not
  listen for `error`, so a dropped idle connection can stop the process.
- **Subscription records** outlast restarts in the storage-backed registry,
  but their streams of updates do not. A record nobody cancels stays until
  its time runs out.
- **Inbox.** With local delivery, commands accepted before a stop
  are delivered after the restart.

## Authentication and browser clients

Spine bounded contexts do not authenticate browser credentials. Build one
application gateway with `@spine-event-engine/auth`. It resolves a verified
session, authorizes the operation, reconstructs trusted `ActorContext` including
tenant, and forwards approved commands, queries, and subscriptions without
forwarding the credential.

Use `@spine-event-engine/client-web` for an explicit gRPC-Web or configured
Connect endpoint. The client does not probe/fallback between protocols and does
not retry commands. Use `@spine-event-engine/client-react` only for React query
and subscription lifecycle; it is not a cache, router, or authentication system.

Subscriptions are best-effort notices. Entity subscriptions need a
`queryOnReconnect` for reconnect/gap recovery. Command validation remains
server-side.

The gateway, not a bounded context, performs the provider, session, and origin
controls defined in the architecture.

- `BrowserServer.open(undefined, { backend: { baseUrl }, … })` starts a
  standalone gateway in front of an application server in another program.
  `authorize` receives each command decoded through the type catalog.
- A standalone gateway with sessions needs `bindings`. `BrowserServer` treats
  them as durable only if they are a `DurableSubscriptionBindings`. Only then
  does it stop expired subscriptions on the application server and restore
  stored ones at start. A wrapper around the store loses both.
- `DurableSubscriptionBindings` runs operations on one subscription one at a
  time. A second activation of an active subscription waits instead of being
  refused. Without `limits.pendingOperationLimit`, any number of operations
  wait; with it, one more is refused as `binding-busy`. A subscription opens
  only for the principal, the actor, and the tenant it was made for.
- `bindings.activate` receives the trusted context, not the session; only
  `authorize` sees the session's principal. Spine may refuse a
  request after `authorize` without calling the bindings.
- The bindings' `create`, `activate`, and `cancel` also take
  `reader: ReaderIdentity`, the principal the subscription belongs
  to. Spine refuses another principal's activation or cancellation.
- Only Spine's cancel effect clears a subscription everywhere it is kept.
  The store receives it only when a browser cancels, or when a subscription
  expires.
- Once the client's `activate` returns, the server has acknowledged the
  subscription, and every later change arrives.
- A query takes id filters and filters on `(column)` fields: `EQUAL` and the
  four comparisons, in nested `ALL` and `EITHER` groups, with an order and a
  limit. A subscription to read models takes id filters and `EQUAL` field
  filters, also on nested paths. A subscription to events takes
  `include_all`, event ids, or `EQUAL` filters on payload fields or on the
  whole `context.past_message`.
- A standalone gateway cannot call the contexts. It asks the application
  server through `@spine-event-engine/client-node`, and reads every state
  that is not internal, process states included.
- A request whose actor or tenant differs from what `contexts` resolves is
  refused, so the client sends the person and organization it learned from the
  gateway.
- `authRoutes` match the whole address, query string included, so they suit
  `POST` with a body, not a provider callback carrying `?code=`. Their
  preflight answers allow no headers, so they serve only pages of the
  gateway's origin, as through a development proxy.
- Without `cookies`, a session is a bearer token. `SignedSessions` needs a
  P-256 key. Without a `SignedTokenRevocation`, `logout` answers `expiryOnly`
  and the token works until it expires. `OpaqueSessions` is created with
  `await OpaqueSessions.create(...)` and keeps sessions in process memory
  unless given a `PersistentOpaqueSessionStore`.
- `PersistentTokenRevocations.create(...)`, given a storage factory, a group,
  and the tokens' issuer and audience, keeps revoked tokens through the
  factory. It forgets none by itself: `purgeExpired(cutoff)` deletes those no
  longer taken.
- `SignedSessions` accepts both ECDSA forms of a signature, so one token has
  two texts with the same `jti`.
- `SignedSessions` accepts a token for `clockSkewSeconds` after it expires, and
  passes `revoke` that last moment.
- `resolve` refuses every token while `isRevoked` fails. `logout` does not call
  `isRevoked`, and stops the session's requests in this process even when
  `revoke` fails.
- `postAndSubscribe` subscribes, waits for the server's acknowledgement, then
  posts. Its subscription brings only the events the command causes directly.
  Spine has no call that returns the event itself; `firstUpdateTimeoutMs` with
  `onFirstUpdateTimeout` bounds the wait.
- `OidcFlow` accepts only HTTPS addresses and requires the `openid` scope.
- `createGoogleProvider` returns `email_verified` as text, and needs
  `clientAuthentication: "client_secret_post"`, or Google refuses the code
  exchange.
- The sign-in flow reports every provider failure the same way and prints
  nothing. Pass the provider a `fetch` that logs a refused answer, and log the
  `reason` of a rejected `OidcFlow.callback`.
- In the application server, post a command in-process with
  `context.commandBus().post(SignalEnvelopes.command({ context, schema, message }))`,
  and read any tenant's state with
  `context.stand().queryVersioned(Schema, { ids: [id] }, { tenantId })`. It
  returns an array of `{ state, version }`, deleted states included. Make a
  message-valued id with `create(IdSchema, …)`.

## Testing boundaries

`BlackBox` tests one built bounded context through a local server and the public
client boundary. Use it for command outcomes, rejections, queries, and local
subscriptions. Use bounded `eventually()` only for genuinely asynchronous
visibility, not for immediate command results.

BlackBox alone does not prove browser behavior, cross-process delivery,
authentication, database deployment, or multi-context choreography. Those need
separate integration and end-to-end tests listed in
`references/architecture.md`.

BlackBox tests import the context from compiled `dist/` (`await
import("../dist/src/index.js")`) because vitest cannot execute Spine's standard
decorators from raw TS source; the root `vitest.config.ts` externalizes `dist`
so handler classes keep the identity the registry registered. Multitenant
BlackBox: pass `{ tenant }` to `BlackBox.from`.

**Testing an event of another context** posts the producing fact directly to
the consumer's BlackBox actor scope: `await box.onBehalfOf("producer")
.postExternalEvent(EventSchema, create(EventSchema, {...}))`. The scope retains
the BlackBox tenant, actor, zone, and timestamp; the event is marked external,
reaches the ordinary handlers, and is not recorded as a context-produced
event. It goes past the broker and its tenant check, so it proves nothing
about the delivery between contexts. Build multitenant consumers with `BlackBox.from(ctx, { tenant })`
and use `box.eventually(query)` when the read-side projection is asynchronous.
