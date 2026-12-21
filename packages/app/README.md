# Access Desk application

The application runs as three servers.

- **The application server** hosts the Identity, Resources, and Tenants bounded
  contexts.
  It knows nothing of browsers, sessions, or identity providers.
- **The delivery server** keeps the messages for the contexts until a worker
  handles them.
- **The gateway** signs people in, keeps their sessions, and decides what each
  may send on. It holds no part of the application and reaches the server over
  the network.

A browser talks only to the gateway.

## Set it up

All of Access Desk is configured in one file, `.env`, in the root of the
repository. Copy [`.env.example`](../../.env.example) there and fill it in.
The file is ignored by Git.

Every setting is required. Nothing is assumed. A server or a script that
misses settings does not start, and names every one missing.

| Variable                                 | Read by             | Meaning                                                                     |
| ---------------------------------------- | ------------------- | --------------------------------------------------------------------------- |
| `ACCESS_DESK_SERVER_HOST`                | server, gateway     | The address the application server listens on.                              |
| `ACCESS_DESK_SERVER_PORT`                | server, gateway     | The port the application server listens on.                                 |
| `ACCESS_DESK_DELIVERY_HOST`              | delivery, server    | The address the delivery server listens on.                                 |
| `ACCESS_DESK_DELIVERY_PORT`              | delivery, server    | The port the delivery server listens on.                                    |
| `ACCESS_DESK_GATEWAY_HOST`               | gateway, web client | The address the gateway listens on.                                         |
| `ACCESS_DESK_GATEWAY_PORT`               | gateway, web client | The port the gateway listens on.                                            |
| `ACCESS_DESK_WEB_HOST`                   | gateway, web client | The address the web client listens on, where Google sends people back.      |
| `ACCESS_DESK_WEB_PORT`                   | gateway, web client | The port the web client listens on.                                         |
| `ACCESS_DESK_API_HOST`                   | web client          | The address the page calls the application at.                              |
| `ACCESS_DESK_API_PORT`                   | web client          | The port the page calls the application at.                                 |
| `GOOGLE_CLIENT_ID`                       | gateway             | The client identifier of the Google OAuth application.                      |
| `GOOGLE_CLIENT_SECRET`                   | gateway             | The client secret of the Google OAuth application.                          |
| `ACCESS_DESK_DATABASE_HOST`              | server, gateway     | The address of the PostgreSQL server.                                       |
| `ACCESS_DESK_DATABASE_PORT`              | server, gateway     | The port of the PostgreSQL server.                                          |
| `ACCESS_DESK_DATABASE_USER`              | server, gateway     | The account to connect to it with.                                          |
| `ACCESS_DESK_DATABASE_PASSWORD`          | server, gateway     | The password of that account, written as it is.                             |
| `ACCESS_DESK_SESSION_KEY`                | gateway             | The P-256 key sessions are signed with, in base64.                          |
| `ACCESS_DESK_APPLICATION_ADMINISTRATORS` | gateway             | The email addresses of the application administrators, separated by commas. |

People sign in through Google. If the gateway cannot reach Google when it
starts, it does not start.

### The database

The application server and the gateway keep their data in PostgreSQL, so a
restart of either loses none of it. The delivery server keeps the messages that
wait in memory only, so a restart of it loses them. All the databases live on
one PostgreSQL server, set by `ACCESS_DESK_DATABASE_HOST`, `_PORT`, `_USER`,
and `_PASSWORD`. For development,
[`deploy/compose.yaml`](../../deploy/compose.yaml) runs one in Docker. From
the repository root:

```sh
pnpm run postgres:start
```

Each time PostgreSQL starts, it creates any of the databases below that are
missing, except the databases of organizations, which are created by hand.

Spine creates the tables itself, but not the databases. `pnpm run postgres:stop`
stops the PostgreSQL server. `pnpm run postgres:delete` removes it, and all
its data.

| Database                              | Used by            | What it stores                                                                                       |
| ------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------- |
| `accessdesk_server`                   | application server | The tenants it keeps, and people and their accounts.                                                 |
| `accessdesk_resources_<organization>` | application server | The data of a single organization: its members, resources, access requests, grants, and audit trail. |
| `accessdesk_gateway`                  | gateway            | Who opened each subscription, the sessions people signed out of, and the sign-ins under way.         |

The application server and the gateway never share a database. The gateway
gets the application's data only by asking the application server.

#### The shared database

In Spine, all contexts of an application share a single storage. Data that
doesn't belong to a particular organization goes into the shared database,
`accessdesk_server`:

- The organizations the server keeps.
- Identity: people, the accounts they sign in with, their email addresses,
  and their memberships. Identity is not split by organization.

#### Organizations

Each organization gets a separate database, named after its identifier: the
database of `teamdev` is `accessdesk_resources_teamdev`. PostgreSQL limits a
database name to 63 characters, so the model limits an identifier to 42
lower-case Latin letters, digits, `-`, and `_`.

The application server works only with the organizations whose tenants are
listed in the tenant index, and rejects requests for any other. The Tenants
bounded context keeps the index in a table of its own in `accessdesk_server`,
and it is the one list of tenants. The server finds the
database of a registered tenant by its identifier when it first needs it. The
application administrator registers a tenant while the server runs, as [Setting up an organization](#setting-up-an-organization)
describes.

#### Subscriptions

When a page in the browser subscribes to updates, both the gateway and the
application server keep a record of the subscription:

- The gateway records who opened it and until when, in `accessdesk_gateway`.
  This way, only that person can activate or cancel it, and the gateway can
  restore it after a restart.
- The application server records what the subscription watches and whether
  it is active, in memory, in the coordinator and every worker. It uses this
  to send updates. A restart of the application server ends the
  subscription, and it gets no more updates until the page subscribes again.
  A subscription to Resources belongs to one organization and gets that
  organization's updates only.

When the person signs out, every subscription they have open stops. The web
client cancels its subscriptions before it signs out, which deletes both
records. A subscription nobody cancels, as when the tab is closed, is kept
until its session would have expired, and then deleted.

#### Sessions

The gateway does not store sessions. A session is a token signed with
`ACCESS_DESK_SESSION_KEY`, and the browser keeps the token. As a result:

- People stay signed in when the gateway restarts.
- Changing the key signs everyone out.

To generate a key:

```sh
pnpm --dir packages/app run session-key
```

The gateway passes each request on to the application server together with
who makes it, and the server trusts it, as only the gateway reaches the server.

A signed token stays valid until it expires, even after the person signs out.
So on sign-out, the gateway saves the token's identifier in
`accessdesk_gateway` and rejects that token from then on. Each sign-out also
deletes the identifiers of the tokens that have expired since.

A sign-in through Google that has started is kept in `accessdesk_gateway` too,
so the person can finish it even when the gateway restarts in between. Each
new sign-in deletes those left unfinished for too long.

#### Tests

Tests never touch the application's databases. Each test
creates new, empty databases named `accessdesk_test_<random>`, with the same
layout as the application, and drops them when it finishes. See
[Testing model](../../.agents/project.md#testing-model).

## Run it

1. Fill in `.env`, as [Set it up](#set-it-up) tells. The session key comes
   from `pnpm --dir packages/app run session-key`.
2. Start PostgreSQL, as [The database](#the-database) tells.
3. Build once, then start each server in a separate terminal, the delivery
   server first:

   ```sh
   pnpm --dir packages/app run build
   ```

   ```sh
   pnpm --dir packages/app run delivery
   ```

   ```sh
   pnpm --dir packages/app run server
   ```

   ```sh
   pnpm --dir packages/app run gateway
   ```

People open the application in the web client,
[`packages/web`](../web/README.md). To run all of it laid out as in production
instead, see [`deploy/README.md`](../../deploy/README.md).

## Setting up an organization

An organization comes in three stages. The first two are the application
administrator's, who signs in with Google under an address
`ACCESS_DESK_APPLICATION_ADMINISTRATORS` lists.

1. Create the organization's database by hand, `accessdesk_resources_<organization>`,
   then register its tenant through the gateway: `RegisterTenant`, a command
   any client sends in a request that names no organization. The web client
   has no page for it. The application server creates the tables of the
   tenant in the organization's database, checks them against the model, and
   the Tenants bounded context lists the tenant in its tenant index, while the
   server runs. The registration ends
   with `TenantRegistered`, or is rejected with `TenantAlreadyRegistered`, or
   with `TenantDatabaseMissing` when the database is not there yet.

2. Create the organization, and register its first organization
   administrator, through the gateway: `CreateOrganization` and
   `RegisterMember`, commands any client gives. The web client has no page for
   them. The gateway takes `RegisterMember` only once the organization is
   created. The registration claims the person for the organization before
   anything else, and nothing undoes the claim. When the person belongs to
   another organization, the registration fails, so register another person.
   Giving a command again changes nothing. An organization keeps its first
   name, and a person registered before keeps their role.

3. The organization administrator signs in with Google, grants read-only
   access at Google as
   [Reading a Google Workspace](#reading-a-google-workspace) describes, and
   sends `PrepareOrganizationImport` with it. The import then shows what
   comes in, or `OrganizationImportPreparationFailed` records that Google
   did not let it read the Workspace. The organization administrator chooses the
   people, the resources, and their policy, and sends
   `ConfirmOrganizationImport`. The web client has no page for the import.

The gateway knows an application administrator by the email address their
session names. It takes from them, beyond what they may do as a member of
their own organization, `RegisterTenant` in a request that names no
organization, those two commands in the organization each request names, and
the events that tell how they ended. The list is kept in
the settings for now, so changing it means restarting the gateway.

## The gateway's endpoints

The gateway has seven dedicated endpoints, for signing in, for the session, and
for the access to a Google Workspace.
Everything else a browser does is a Spine command, query, or subscription sent
to the same address; see [What passes through](#what-passes-through).

Every dedicated endpoint works the same way:

- It takes `POST` with a JSON object as the body. Send `{}` when there is
  nothing to send. The body may be at most 16 KiB.
- It answers only the page the web client serves, by the `Origin`
  header of the request.
- Where it needs a session, send the session as `Authorization: Bearer <token>`.
- It answers JSON, which must not be cached.

| Status | Body                           | Means                                                            |
| ------ | ------------------------------ | ---------------------------------------------------------------- |
| `200`  | as each endpoint describes     | Done.                                                            |
| `401`  | `{ "error": "not signed in" }` | The endpoint needs a session, and there is none or it has ended. |
| `403`  | `{ "error": "refused" }`       | The person may not do this, or the request is malformed.         |
| `503`  | `{ "error": "try again" }`     | The gateway could not do it just now.                            |

### Signing in

A person signs in in four steps.

1. The page asks which providers it may offer: `/auth/options`.
2. The person chooses one. The page makes up a secret, keeps it, and starts
   the sign-in with the secret's fingerprint: `/auth/external/start`.
3. The page sends the browser to the address it was given. The provider
   confirms the person and sends them back to the page, with `code` and
   `state` in the address.
4. The page finishes the sign-in with those and the secret:
   `/auth/external/complete`. The answer carries the session.

#### `POST /auth/options`

Lists the identity providers a sign-in page may offer. Needs no session.

Send `{}`.

Answers `200`:

```json
{ "external": [{ "key": "google", "label": "Google" }] }
```

`key` is what `/auth/external/start` takes as `provider`. `label` is the name
to show. An empty list means nobody can sign in.

#### `POST /auth/external/start`

Starts a sign-in through one provider. Needs no session.

| Field           | Value                                                                               |
| --------------- | ----------------------------------------------------------------------------------- |
| `provider`      | A `key` of `/auth/options`.                                                         |
| `codeChallenge` | The SHA-256 of a secret the browser has just made up, in base64url without padding. |

The browser keeps the secret itself, 43 to 128 characters long, until the
provider sends the person back.

Answers `200` with the provider's address to send the person to:

```json
{ "authorizationUrl": "https://accounts.google.com/o/oauth2/v2/auth?..." }
```

Answers `403` for a provider that is not set up or a missing `codeChallenge`.

#### `POST /auth/external/complete`

Finishes a sign-in and gives the person a session. Needs no session.

| Field          | Value                                                 |
| -------------- | ----------------------------------------------------- |
| `provider`     | The `key` the sign-in was started with.               |
| `state`        | The `state` the provider put in the address.          |
| `code`         | The `code` the provider put in the address.           |
| `codeVerifier` | The secret whose SHA-256 was sent as `codeChallenge`. |

Answers `200`:

```json
{
  "token": "…",
  "person": { "id": "…", "email": "noah@acme.example", "name": "Noah Reyes" },
  "organization": "acme"
}
```

`token` is the session. It works in the organization the person belongs to,
named in `organization`, or in none when that is `null`. It stops working
eight hours after sign-in, or when the person signs out.

Answers `403` when the sign-in was never started or was already finished, when
the secret does not match, or when the provider confirmed no account with a
verified email address. The gateway's console says which.

### The session

#### `POST /auth/session`

Tells who is signed in and which organization they belong to. Call it when the
page opens, to learn whether the session it kept is still good, and again
after the person signs in. Needs a session.

Send `{}`.

Answers `200`:

```json
{
  "person": {
    "id": "…",
    "email": "noah@acme.example",
    "name": "Noah Reyes",
    "picture": "https://lh3.googleusercontent.com/a/…"
  },
  "accounts": [{ "provider": "google", "subject": "1001" }],
  "organization": { "id": "acme", "name": "acme", "role": "administrator" },
  "applicationAdministrator": false
}
```

| Field                      | Value                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `person`                   | The signed-in person, with the `picture` of the account they signed in with, or `null` when it has none.                                                            |
| `accounts`                 | The accounts the person signs in with, each by its provider and the name the provider gives it.                                                                     |
| `organization`             | The organization the session works in, or `null` when the person belongs to none: its `id`, its `name`, and the person's `role` there, `member` or `administrator`. |
| `applicationAdministrator` | Whether the person is an application administrator.                                                                                                                 |

A person who was added to an organization after they signed in sees it from
their next sign-in.

The picture is the one the provider gave at sign-in. The Google provider keeps
only a picture served over HTTPS from `lh3.googleusercontent.com`. The session
holds the picture, and the Identity bounded context never learns it, so a new
picture shows from the next sign-in.

Answers `401` when there is no session or it has ended.

#### `POST /auth/sign-out`

Ends the session, so its token stops working, and stops every subscription
opened under it. Send `{}` with the session to end. Answers `200` with `{}`,
also when there was no session to end, and `503` with
`{ "error": "try again" }` when the gateway could not remember that the
session ended: the token then still works, so sign out again.

### Reading a Google Workspace

A person of an organization gets read-only access to the organization's
Google Workspace in four steps, as a person signs in. The access issues no
session, and only an organization administrator may send the command with it.

1. The page makes up a secret, keeps it, and starts with the secret's
   fingerprint: `/auth/google/access/start`.
2. The page sends the browser to the address it was given. Google asks the
   person to grant the access and sends them back to
   `/organization/import/google-workspace`, with `code` and `state` in the
   address.
3. The page finishes with those and the secret: `/auth/google/access/complete`.
   The answer carries the access.
4. The page sends `PrepareOrganizationImport` with the Google Workspace and
   the access in its `OrganizationSource`.

#### `POST /auth/google/access/start`

Starts getting the access. Needs the session of a person in an organization.

| Field           | Value                                                                               |
| --------------- | ----------------------------------------------------------------------------------- |
| `codeChallenge` | The SHA-256 of a secret the browser has just made up, in base64url without padding. |

Answers `200` with Google's address to send the person to:

```json
{ "authorizationUrl": "https://accounts.google.com/o/oauth2/v2/auth?..." }
```

Answers `403` for a person who belongs to no organization, or a missing
`codeChallenge`.

#### `POST /auth/google/access/complete`

Finishes getting the access and gives it. Needs a session of the person who
started it, in the same organization.

| Field          | Value                                                 |
| -------------- | ----------------------------------------------------- |
| `state`        | The `state` Google put in the address.                |
| `code`         | The `code` Google put in the address.                 |
| `codeVerifier` | The secret whose SHA-256 was sent as `codeChallenge`. |

Answers `200`:

```json
{ "accessToken": "…" }
```

`accessToken` expires within the hour. When Google granted the
access without a scope a reading needs, the answer is `{ "missing": [ … ] }`
instead.

Answers `403` when getting the access was never started or was already
finished, when the secret does not match, or when Google granted it for
another account. Answers `503` when Google could not be reached or limited how
often it is asked; getting the access then starts again.

### What passes through

Commands, queries, and subscriptions go through the Spine services at the same
address, with the same `Authorization` header, as the Spine web client sends
them. The gateway judges each as it passes and refuses whatever is not listed
here.

A request or an answer may be at most 4 MiB, and a request that opens a
subscription at most 1 MiB. Up to 64 updates of one subscription, 1 MiB in
all, may wait for the browser. One more closes the subscription's stream.

A request names the organization it acts in, which must be the one the person
belongs to. An application administrator also sets up the organization a
request names, and registers tenants in a request that names no organization.

| Request                                                             | Who may send it                                                                                             |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `RegisterMember`                                                    | An organization administrator, for their organization, in their own name.                                   |
| `PrepareOrganizationImport`, naming its outside system              | An organization administrator, for their organization, in their own name.                                   |
| `ConfirmOrganizationImport`                                         | An organization administrator, for their organization, in their own name.                                   |
| `SubmitAccessRequest`, `SubmitAccessExtensionRequest`               | A member, as the requester.                                                                                 |
| `CancelAccessRequest`                                               | The member who made the request.                                                                            |
| `ApproveAccessRequest`, `DenyAccessRequest`, `RevokeAccessGrant`    | A member, as the manager. The domain checks that they manage the resource.                                  |
| `OpenResourceForRequests`, `CloseResourceForRequests`               | A manager of the resource, or an organization administrator.                                                |
| `RegisterResource`                                                  | An organization administrator, for their organization.                                                      |
| Query or subscription on a read model                               | A member, as [What a member may read](#what-a-member-may-read) describes.                                   |
| Subscription to the outcome of a command                            | The member who sent it, as [Outcomes a member may subscribe to](#outcomes-a-member-may-subscribe-to) lists. |
| Opening or canceling a subscription                                 | The person who made it, in the organization they made it in.                                                |
| `CreateOrganization`                                                | An application administrator, for the organization the request names.                                       |
| `RegisterMember` of an organization administrator, in nobody's name | An application administrator, for the organization the request names.                                       |
| Subscription to how those two end                                   | An application administrator, in the organization the request names.                                        |
| `RegisterTenant`                                                    | An application administrator, in a request that names no organization.                                      |
| Subscription to how registering a tenant ends                       | An application administrator, in a request that names no organization.                                      |

### What a member may read

A member reads and watches the organization and its catalog freely. Everything
else they see only where it concerns them, so a query or a subscription must
say whose it wants. It says so by one condition alone: that one column equals
one value. A request with no condition, with several, or with another one is
refused.

| Read model                 | The request must ask for                      | Who may ask                          |
| -------------------------- | --------------------------------------------- | ------------------------------------ |
| `OrganizationView`         | anything                                      | Any member.                          |
| `ResourceCatalogItem`      | anything                                      | Any member.                          |
| `AccessRequestView`        | `requester` equal to the person's identifier  | The member themselves.               |
| `AccessRequestView`        | `resource` equal to one resource's identifier | A manager of that resource.          |
| `AccessGrantView`          | `grantee` equal to the person's identifier    | The member themselves.               |
| `AccessGrantView`          | `resource` equal to one resource's identifier | A manager of that resource.          |
| `AccessDecisionAssignment` | the one kept under the person's identifier    | The member themselves, as a manager. |
| `AuditEntry`               | `resource` equal to one resource's identifier | A manager of that resource.          |
| `AuditEntry`               | anything                                      | An organization administrator.       |
| `OrganizationImport`       | anything                                      | An organization administrator.       |

An organization administrator may also watch
`OrganizationImportPreparationFailed` and the rejection
`OrganizationAlreadyImported` in their organization.

A subscription takes the same condition as a filter on its topic. The decision
queue is asked for by its identifier, which is the manager's identifier.

### Outcomes a member may subscribe to

A member may subscribe to the outcome of a command they sent, but only of the
commands the table names, and only to the events and the rejections it names
for each.

The subscription asks for the outcome by one condition alone. The event's
`context.past_message` equals the origin of the command. That origin, and the
subscription, name the member as the actor and their organization as the
tenant. `postAndSubscribe` of the Spine web client builds such a subscription.

| Command                        | Outcomes a member may subscribe to                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `SubmitAccessRequest`          | `AccessRequestSubmissionStarted`, or `ResourceNotOpenForRequests`, `AccessLevelNotOffered`, `RequestAlreadyPending` |
| `SubmitAccessExtensionRequest` | `AccessExtensionRequestSubmissionStarted`, or `ResourceNotOpenForRequests`, `RequestAlreadyPending`                 |
| `CancelAccessRequest`          | `AccessRequestCanceled`, or `RequestAlreadyDecided`                                                                 |
| `DenyAccessRequest`            | `AccessRequestDenied`, or `RequestAlreadyDecided`, `NotAnEligibleManager`                                           |
| `RevokeAccessGrant`            | `AccessGrantRevoked`, or `NotResourceManager`, `AccessGrantNotActive`                                               |

`AccessRequestDenied` and `AccessGrantRevoked` carry the reason the manager
gave. A manager subscribes to them only as the outcome of their own denial or
revocation, and no member reads them any other way.

How a request ends after it starts, submitted or failed, approved or denied,
shows in `AccessRequestView`.
