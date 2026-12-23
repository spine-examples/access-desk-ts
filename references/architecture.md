# Access Desk Architecture Requirements

## Status and authority

This document is the canonical architectural baseline for Access Desk. The PRD
remains product input but does not override this document where they conflict.

`references/event-storming.md` is the canonical current model snapshot — the
aggregates, process managers, and command→event transitions from the board. This
architecture and explicit user decisions govern where they differ; they do not
license rewriting the board.

**Must**, **must not**, and **required** mark architectural requirements. Exact
message names remain contract-design choices unless stated otherwise.

## Product posture

Access Desk is a demo-sized access request and approval application with
production-shaped architecture. It must be runnable as a demonstration, but its
domain boundaries, security, persistence, reliability, and tests must be
production-suitable foundations. Disposable shortcuts are acceptable only in
peripheral demo adapters, not in the domain or integration design.

The repository is independent of the Spine TS source repository and consumes
published npm artifacts from one exact compatible snapshot family. Runtime
baseline: Node.js 24 or newer, pnpm 11.9, strict TypeScript, and ESM.

## System shape

The system has three bounded contexts:

| Bounded context | Keeps                                                                                                                                                                                  | Tenant mode          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Identity        | People, the accounts they sign in with, their email addresses, and the organization each belongs to                                                                                    | Global/single-tenant |
| Resources       | Organizations, their members, resources, ordered access levels, resource managers, request policy, requests, approval decisions, grants, extensions, revocation, and audit projections | Organization-scoped  |
| Tenants         | The tenants of the organizations                                                                                                                                                       | Global/single-tenant |

The application runs as three servers. The application server hosts the
contexts, as a coordinator and its workers: each worker is a separate process
with all three contexts. The delivery server keeps the messages for the contexts
until a worker handles them. The gateway is a separate server that reaches
the application server over the network, and it is the only one a browser
talks to.

The application server and the gateway store their data in PostgreSQL, and so
do the tests. The application server stores each organization in a separate
database. Everything that belongs to no single organization goes into one
shared database: people, their accounts, email addresses, memberships, and
the tenants.
The server works only with the organizations whose tenants are registered in
the shared database, each with a database of its own. An organization's
database is named after its identifier, `accessdesk_resources_<organization>`.
PostgreSQL allows a database name of 63 characters, so the model limits an
organization's identifier to 42. The gateway stores who opened each
subscription, the sessions people signed out of, and the sign-ins under way in
a separate database. The delivery server keeps the messages that wait in
memory only, and the application server keeps the subscriptions in memory.

Each worker of the application server hosts all three contexts.
Co-location does not weaken the boundaries: each context must have a separate model
package, generated module, `BoundedContext` instance, repositories, storage
layout, handlers, and ownership. Direct cross-context entity, repository, or
application-service calls are forbidden.

The contexts exchange no events. The one cross-context step is the Resources
bounded context asking the Identity bounded context to claim the person an
organization registers as a member. It sends a command there through a client
of the application server, and waits for the person, as the membership flow
below describes. The Tenants bounded context keeps the tenant index of the
application in a table of its own, and lists there each tenant it registers.
The Resources bounded context takes work only in a listed tenant, so no
message passes between the two. The Identity and Tenants bounded contexts
depend on no other. Shared
packages may contain wire contracts and value types, but never another
context's behavior or mutable state. A context that sends another a command
depends on that context's model package for its schema.

## Tenant, identity, and authorization model

Organization is the tenant.

- `PersonId` is global and is not an email address.
- A person may sign in with several accounts. An account is named by its
  provider and the permanent name the provider gives it. Accounts are one
  person when their providers confirm the same email address.
  Only an address the provider has verified counts.
- An account is linked to its person once.
- A person belongs to one organization, and stays in it. An organization
  administrator registers people in the organization by email address.
- An organization registers its members in the Resources bounded context,
  keyed by the email address within the organization, with their role and the
  organization administrator who registered them. It keeps them by person and
  email address.
- To register a person by email address, the organization asks the Identity bounded context
  to claim the person under it as a member. It asks in a step of its own,
  once the registration started, so registering waits for nobody. The
  Identity bounded context keeps the membership of each email address, keyed
  by the address, so an address belongs to one organization even when two
  organizations claim its person at once. The first keeps it, and the other
  organization's registration fails. Once a claim started, it goes on to its
  end, and claiming the person again is rejected, even for the same
  organization.
- Claiming a member registers the address, the same way signing in does. When
  nobody has signed in under it yet, a new person is registered for it,
  without a name or an account. The person joins the organization, and the
  claim names them. Only then does the organization list the person. The
  application gives the Resources bounded context a client of the application
  server for this.
- The organization keeps the role a member holds in the Resources bounded
  context. The Identity bounded context keeps only which organization an
  address belongs to.
- Whoever first signs in under a claimed address is that person. The sign-in
  adds their account, and gives the person their name.
- A person who signs in works in the organization they belong to. A person who
  belongs to none can do nothing yet. An organization comes in as "Organizations
  coming in" describes.
- Every tenant-scoped request, query, subscription, inbox row, and audit
  record carries exactly one `OrganizationId` represented
  at the Spine boundary as the authoritative `TenantId`.
- A trusted gateway resolves the session it signed into the actor and their
  organization. Client command fields must not be trusted as actor or
  tenant authority.
- The Resources bounded context is multitenant, and the Identity and Tenants
  bounded contexts are single-tenant. The gateway carries the signed-in person
  into the Resources bounded context as the actor.
- Roles and permissions are organization-scoped. A role in one organization
  gives no authority in another.
- Storage namespaces and context-prefixed kinds provide defense in depth; they
  never replace handler, query, subscription, and gateway authorization.

Authentication sits behind a provider abstraction in the gateway. Google is
the outside provider, through `@spine-event-engine/auth`, with one
registration for the whole installation; organizations supply nothing.
There is no other way to sign in. The tokens of a sign-in are used for the one
exchange and discarded, never stored in the browser or passed into a bounded
context.

Reading an organization's Google Workspace is a separate authorization, not a
sign-in. A signed-in person of an organization grants Access Desk read-only
access at Google, online and for their own Google account, and Google sends
the browser back to a page of its own. The gateway exchanges the code with the
client secret and a PKCE secret it keeps, bound to a secret
the browser keeps, checks the account and the scopes granted, and answers the
page with the access. The page sends `PrepareOrganizationImport` with the
Google Workspace and the access in its `OrganizationSource`, like any other
command. That access is the one provider token that reaches a bounded context. The
Organization Import process keeps it in `OrganizationImportPreparationStarted`,
so the event store holds it, and the Workspace is read with it. No state or
view holds it, and Access Desk does not revoke it. The access stays until it
ends, within the hour. A rejection keeps the command it rejects, with the
access; a browser that watches the rejection gets it without the command.
Only an organization administrator may send `PrepareOrganizationImport`, and
only from one of the outside systems Access Desk imports from. A browser
may not send `ReadOrganizationSource`, nor watch
`OrganizationImportPreparationStarted` or `OrganizationSourceReadingFailed`.

The gateway issues a session at sign-in, bound to the organization the
person belongs to, when they belong to one. The session's token carries the
gateway's signature, so it stays good when the gateway restarts. The gateway
remembers the sessions that were ended, so their tokens stay refused. For every
command, query, and subscription the gateway takes the actor and the
organization from the session, refuses a request that names another, checks
that the person is a member, and admits only the commands a person may give. A
command only the application gives, such as creating a grant, is refused from
any client. The gateway keeps dedicated endpoints only for signing in, the session, and
signing out, and for the access to a Google Workspace. Everything else is a
command, a query, or a subscription it judges
as it passes, including registering a member. Every request a person sends
goes to the organization of their session, except the commands of an
application administrator. An organization administrator reads the members
from the organization itself.

A member can read and watch the organization and its catalog. Everything else
they see only where it concerns them:

- the requests they made and the grants they hold;
- their queue of requests to decide;
- for a resource they manage, its requests, grants, and audit trail.

So a query or a subscription must say whose data it wants, with exactly one
condition on one column, or ask for the decision queue by its identifier,
which is the manager's. A subscription may also ask for the outcome of a
command the member sent: the event it causes, or the rejection. The gateway
refuses anything else. An organization administrator can also read the
organization's audit trail and its import, and watch the preparation of the
import fail or be rejected.

What a browser watches belongs to the session it was opened under. When the
session ends, because the person signs out, the gateway stops everything opened
under it.

### Roles, relations, and fine-grained authorization

Authority takes two forms, both organization-scoped.

A **role** is standing authority a person holds in the organization itself:
Member (the baseline every member holds, who may act as a requester) and
Organization Administrator, who registers people in the organization, registers resources,
opens and closes any resource for requests, imports the organization once, and
reads the audit trail of the whole organization.

A **relation** is a position toward one specific entity, read from domain state
rather than granted as a role: the **manager** of a resource and the
**requester** of a request (`resource#manager`, `request#requester`).

A resource has one or more managers, named when it is created. Manager is a
relation, not an organization-wide role, and every manager of a resource holds
the same authority, with no split into owners and administrators of a resource
and no approver priority.

Authorization is fine-grained and enforced as a domain invariant: only a current
manager of a resource may decide its access requests or revoke its grants,
checked per entity inside the `AccessRequest` and grant boundaries, not by a
separate authorization service or stored permission list. The trusted gateway
still performs coarse role- and tenant-level authorization of every command,
query, and subscription as defense in depth; it never replaces the domain
invariant, and a caller-supplied identifier is never authority.

The gateway holds no domain logic. A business rule, such as an organization
being imported only once, is checked by the bounded context that keeps the
state it depends on. A command that breaks it is rejected there, with a
rejection of the domain, before any work it would start. The gateway decides
only who may send what, from the session, the role, and the tenant.

## Organizations coming in

An organization comes in three stages, each through the gateway. Only the
organization's database is created by hand, before the first stage.

1. **Tenant registration.** The application administrator sends
   `RegisterTenant` with the organization's identifier, in a request that
   names no organization. The `Tenant` aggregate of the Tenants bounded
   context creates the tenant's tables in the organization's database, checks
   them against the model, and lists the tenant in the tenant index. Every
   worker of a
   running application server takes the tenant's messages from then on, with
   no restart. A tenant is registered once. When the organization has no
   database yet, the registration is rejected with `TenantDatabaseMissing`.
2. **Organization and its first organization administrator.** The
   application administrator gives `CreateOrganization`, with the
   organization's identifier and name, and then, once the organization is
   created, `RegisterMember` for its first organization administrator by
   email address, as a separate act.
   These are ordinary commands, sent through the gateway. The application
   administrator signs in with Google like anybody else, and the gateway
   knows them by an email address the settings list, for now. Beyond what
   they may do as a member, it takes from them only these two commands, in
   the organization the request names, and the events that tell how they
   ended. A request of theirs that names no organization works with the
   tenants: it registers one, watches how the registration ended, or reads
   the registered tenants.
   An organization may wait for its first organization administrator. When
   the person belongs to another organization, the application administrator
   registers another one.
3. **Import.** That organization administrator signs in with Google,
   prepares the import from the Google Workspace with the access they grant
   at Google, looks it over, and confirms it. The Organization Import process
   rejects the preparation of an organization imported already, before
   anything is read. Otherwise it asks for the outside system of the
   organization to be read, with the access. The reading emits
   `OrganizationSourceRead` with the imported organization, and the process
   prepares itself with what the event carries. If the outside system
   cannot be read, the reading is rejected with
   `OrganizationSourceReadingFailed`, and the process records
   `OrganizationImportPreparationFailed`, keeping what it prepared before.
   The process knows no outside system, and an import from another system
   needs only another case of `OrganizationSource` and its reader.

The reading is one standalone handler, `OrganizationSourceReading`, an
asynchronous command handler. It reads through the port
`OrganizationSourceReader`, and picks the reader by the kind of the
`OrganizationSource` the command carries. The Google adapter,
`GoogleWorkspaceReader`, is a reader of plain code. It reads
the Workspace with the access, and translates it at once into the imported
organization. The reading runs in the process the command came to, apart
from the delivery of messages, so it holds up no shard while it waits for
Google, up to 30 seconds. A reading cut short by a stopped process is lost,
and the organization administrator prepares the import again.

The Organization Import process registers every member at once, then every
chosen resource at once, through the commands an organization administrator
gives by hand, with their rules. A resource is managed by those of its managers
who were imported, or by the organization administrator who confirmed when
none was, and is imported closed for requests. A person of another organization
and a resource whose name is taken cannot be imported, and the import records
each with the reason. An organization administrator reads and watches the
import itself as it goes. An import whose registration of a member or a resource stops waits
for good; nothing moves it on. A resource's identifier follows from the
organization and from what the resource is in the source, so preparing again
keeps it, and registering it again finds it there already. The import remembers
where it came from. An organization is imported once.
The access people hold in the source today is not imported, because people
request access in Access Desk.

## Policy ownership in the Resources bounded context

The Resources bounded context is authoritative for organizations, their
members, resources, and resource policy. The Identity bounded context is
authoritative for who belongs to which organization.
A resource carries descriptive catalog attributes — its
identity, description, and category — that describe it for browsing but are not
access decision rules.

Names are display attributes, not identifiers. An organization has an
`OrganizationId` and a resource a system-generated `ResourceId` UUID; the
human-readable name is separate and may change. Resource names are unique
within their organization, compared case-insensitively. Organization names are
not compared. Access levels are named per resource and are likewise unique and
case-insensitive within that resource.

Resource-name uniqueness is enforced by the Organization aggregate, which keeps
the set of resource names and performs the authoritative, serialized check when
handling `Add Resource`. Because the `ResourceId` is a system-generated UUID, the
name is checked only at that recording step, not at the request. If recording is
rejected for a duplicate name, Resource Registration compensates by deleting the
created resource and reports `Resource Registration Failed`; the rejected
resource is never recorded. On success it reports `Resource Registered`. (See
`references/event-storming.md` for the full transition sequence.)

Its **policy** is the access decision rules the request-and-approval process
consumes, and includes:

- whether new requests are open;
- the data-sensitivity classification;
- one or more resource managers;
- ordered, resource-specific access levels;
- maximum permitted duration.

A resource's **managers** are its resource-scoped relation. Any manager may decide
the resource's access requests, revoke and remediate its grants, and open or close
it for requests. All managers of a resource hold the same authority; there is no
split into owners and administrators of a resource, and no approver priority. The managers are set when
the resource is created and always number at least one. An organization
administrator may also open or close any resource; requests and grants stay
with its managers.

Because requests, approvals, and policy live in one context, the
request-and-approval process reads `ResourceCatalogItem` directly rather than
mirroring policy from external facts. The request captures the policy facts it
needs at admission so a later decision does not depend on subsequent policy
changes.

Closing a resource prevents new requests. Requests already accepted while the
resource was open remain eligible for decision. The request captures the policy
facts necessary to explain and complete that decision.

Access levels are ordered only within their resource. The ordering supports
same-or-stronger access checks; it is not a universal permissions language.

## Request and approval invariants

A submitted request is immutable. Changing resource, level, justification, or
time requires canceling/closing the existing request and submitting a new one.

Submission must enforce all the following:

- The requester is a member of the tenant organization.
- The resource belongs to that organization and was open when the request was
  accepted.
- The requested level is offered by that resource.
- The request gives a justification.
- The time specification is valid — the access ends after it begins — and
  within the maximum duration.
- The requester does not already hold same-or-stronger access for the relevant
  interval.
- No other nonterminal request by the same requester for the same resource has
  any overlapping requested interval, regardless of access level. Intervals are
  half-open, so `[a,b)` and `[b,c)` do not overlap.

Conflicting nonterminal requests use a duplicate-request rejection. Conflicts
with grants that are not revoked, whether their period has begun or not, use the
existing-access policy and a distinct business rejection. Access already held
is checked when a request is submitted, not again when it is approved.

Any manager captured from the resource policy may decide a pending request; no
approver is assigned. Admission preserves policy order and removes duplicate
manager identifiers. A requester who is also a manager may decide their
request. Approval or denial is terminal and happens at most once. Denial
requires a reason. Concurrent decisions on one request are handled one at a
time, so only the first is accepted and the others are rejected with
`RequestAlreadyDecided`.

## Request and grant lifecycles

Requests and grants are separate lifecycles. The request is a process. The
grants one person holds to one resource form one aggregate, Resource Access,
which reads nothing but its state.

A submission is checked before the request is accepted, and changes no grant:

1. The requester submits a request, which is checked against the resource's
   policy from the catalog.
2. The requester's access to the resource checks what the request asks for:
   the requested access, or the requested extension of a grant. Both checks
   bring the longest total access the resource permits.
3. When the check rejects — access already held, too long, or a grant that
   gives no access — the submission fails and the request ends without effect.
   Otherwise the request is submitted and awaits a manager's decision.

A first-time request and an extension request record the start and the
failure of their submission with their events.

Grants change only after approval.

A manager's approval takes effect on the grant before the request counts as
approved:

1. The manager approves a pending request.
2. A first-time request asks for its grant to be created, and an extension
   request asks for the grant it names to be extended.
3. Once the grant is created or extended, the request is approved.
4. When the grant to extend gives no access (`AccessGrantNotActive`), the
   approval fails and the request ends without effect.

While the grant is asked, the request accepts no other decision.

Request statuses are submission started, submission failed, pending,
approval started, approved, approval failed, denied, and canceled.

Any manager of the granting resource may revoke it, with a reason, until its
end, whether its period has begun or not. The managers are those of the
approved request, which the person's access to the resource keeps. That access
keeps only what it decides by: each grant's level and period, and those
managers. A grant that ended or was revoked is forgotten there. The grant's
read model shows the request that issued it and each extension request that
moved its end, so who approved the access is read from those requests.
Revocation authority is scoped to that resource, not the organization.

An extension:

- submission requires a grant that gives access now;
- adds a duration of a minute at least to the grant's end, proposing the
  later end it would have, and changes no other grant field;
- requires a separate approval task and decision;
- is capped by the resource's maximum **total grant lifetime**, not an
  independent duration per extension, checked when the extension is submitted.

When a grant is revoked, its pending extension tasks leave the decision queue.
An extension requested after that adds its task again. Immutable facts remain
in history.

## Time semantics

Canonical timestamps are UTC and business precision is one minute. Every
interval is half-open `[start, end)`. Every duration of access, the maximum
a resource permits included, lasts a minute at least.

### Immediate access

An immediate request stores a duration rather than a chosen absolute end. If
approval is accepted at time `A`, its effective grant interval is
`[A, A + duration)`. The countdown begins at approval, not submission.

### Scheduled access

A scheduled request stores an explicit requested interval `[S,E)`. When
approval is accepted at `A`:

- `A < S`: the grant keeps `[S, E)`, and gives access from `S`.
- `S <= A < E`: the grant covers `[A, E)` and gives access at once. The
  requested `S` and `E` are kept on the request for history.
- `A >= E`: the grant keeps `[S, E)`, which has already ended, so it never
  gives access.

All time-based code reads the current time from Spine's `Time`; tests install
a separate time provider and must not depend on arbitrary sleeping.

For maximum-total-lifetime checks after a delayed scheduled approval, use the
grant's effective start through the proposed new end, while preserving the
originally requested interval for audit.

## Audit in the Resources bounded context

Audit is an internal component of the Resources bounded context, not a
separate context: audit projections built from its durable facts. They must be idempotent,
immutable, organization-scoped, and rebuildable from durable facts. The events
they record carry no secrets. Audit ingestion must not
synchronously block the originating business command.

The audit trail is the `AuditEntry` read model. Every accepted action in the
creation of the organization, the registration of its members, the import, and the
resource, request, and grant flows adds one entry. An entry stores the event
exactly as it was recorded, plus three fields used to find and sort entries:
when it happened, who did it, and which resource it concerns. Anything else,
such as a reason, is read from the event itself. A reader that knows the
application's types can turn any entry into JSON, whatever its event.

The actor of an entry is a person. An action of the application administrator,
such as creating the organization or registering its first organization
administrator, names nobody, and so does every action that follows from it.

Each entry records one change of one thing, such as a resource or a request.
Its ID is a name-based UUID (version 5) of what changed, the version of it, and
the type of the event. So the same action always gets the same ID, however
many times its event is delivered or the audit trail is rebuilt, and two
actions never share an entry, even when one command led to both. An entry is
never replaced. An action that does not say what changed gets no
entry, and is logged as an error instead.

Audit projections and human-readable timelines are derived views, not editable
sources of truth. Retention/export policy remains a deployment decision and
must be documented before production use.

## Browser and read-side behavior

The web client is React with Vite, `react-router`,
`@spine-event-engine/client-web`, and `@spine-event-engine/client-react`. It
reads where it calls the application from `/config.json` as it opens, so one
build runs anywhere.

- The browser connects through the authenticated application gateway, never a
  trusted private backend directly.
- Server-side authorization applies consistently to commands, queries, and
  subscriptions.
- Command acknowledgement does not imply that an asynchronous projection is
  already current.
- Entity subscriptions are hints. After connection loss, a detected gap, a
  tenant switch, malformed delivery, or an important command outcome, perform
  an authoritative query and replace stale client state.
- Required screens and flows remain accessible by keyboard, expose readable
  state/error text, and do not depend on color alone.

### Notifications and timeline

In-application notifications and timeline entries are derived read-side views —
pending manager decisions, request status, active-access changes, and the audit
timeline — over durable facts, surfaced through the same authenticated
subscriptions and authoritative re-query as every other screen. A subscription
is a best-effort hint; a missed notification is repaired by the next
authoritative query, never a guaranteed push. External channels such as email or
mobile push are outside the baseline; if added they must consume durable
integration facts and follow the same tenant, authorization, and redaction rules
as Audit.
