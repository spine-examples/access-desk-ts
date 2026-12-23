# Access Desk

A demo-sized access request and approval application built
on [Spine TS](https://github.com/SpineEventEngine/spine-ts).

Organizations grant their members time-bounded access to resources. A member
requests access, a manager of the resource approves or denies it, and the
access lasts until it ends or a manager revokes it. Every decision is kept in
an audit trail.

## Status

Under development. People sign in through Google, request access to the
resources of their organization, follow their requests, and request the
extension of the access they hold. The application server also takes the
decisions of managers and the work of organization and application
administrators, and the web client does not show them yet.

## How it is built

| Folder                                     | What it is                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| [`packages/identity`](packages/identity)   | The Identity bounded context: people, their accounts, and their memberships.                                        |
| [`packages/resources`](packages/resources) | The Resources bounded context: organizations, resources, requests, and grants.                                      |
| [`packages/tenants`](packages/tenants)     | The Tenants bounded context: the tenants of the organizations.                                                      |
| [`packages/app`](packages/app/README.md)   | The application server, its delivery server, and the gateway browsers call it through.                              |
| [`packages/web`](packages/web/README.md)   | The web client.                                                                                                     |
| [`packages/testing`](packages/testing)     | The setup the tests of the application server and the bounded contexts share.                                       |
| [`deploy`](deploy/README.md)               | The Docker images and the Compose file that run every service in a container of its own, laid out as in production. |

## Development

### Prerequisites

- Node.js 24 or newer.
- pnpm 11.9 or newer.
- Docker with Compose 2.30 or newer.

### Set it up

1. Install the workspace:

   ```sh
   pnpm install
   ```

2. Copy [`.env.example`](.env.example) to `.env` and fill in every setting.
   Every server and script reads its settings from there. Besides the
   database, the gateway needs:
   - a Google OAuth client, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`;
   - the email addresses of the application administrators,
     `ACCESS_DESK_APPLICATION_ADMINISTRATORS`;
   - the session key, `ACCESS_DESK_SESSION_KEY`, which this prints:

     ```sh
     pnpm --dir packages/app run session-key
     ```

3. Make the certificate of the page and the application once:

   ```sh
   pnpm --dir packages/web run cert
   ```

4. Register `https://<ACCESS_DESK_WEB_HOST>:<ACCESS_DESK_WEB_PORT>/`, with the
   trailing `/`, and
   `https://<ACCESS_DESK_WEB_HOST>:<ACCESS_DESK_WEB_PORT>/organization/import/google-workspace`
   as authorized redirect addresses of the Google OAuth client.

5. For an organization to be read from its Google Workspace, set up the
   Google Cloud project of that client:
   1. Enable the Admin SDK API and the Google Drive API.
   2. Under Data access, add the scopes `admin.directory.user.readonly`,
      `admin.directory.group.readonly`, and `drive.readonly`.
   3. Under Audience, add each Workspace super admin who imports as a test
      user, because an app in Testing grants these scopes to test users only.
   4. A Workspace whose admin console limits third-party apps allows Access
      Desk under Security, API controls, App access control.

### Check the workspace

Start PostgreSQL, then build, typecheck, lint, and test:

```sh
pnpm run postgres:start
```

```sh
pnpm run verify
```

### Run it in containers

Every service runs in a container of its own, laid out as in production: the
page at one address, the application at another. Build the images and start
the containers:

```sh
pnpm run containers:start
```

[`deploy/README.md`](deploy/README.md) describes how to open the page, stop and
remove the containers, and how they are laid out.

### Run each server on this machine

For development without containers, start the delivery server, the
application server, and the gateway as
[`packages/app/README.md`](packages/app/README.md) describes, and
the web client as [`packages/web/README.md`](packages/web/README.md) describes.

## Documentation

- [Product Requirements Document](PRD.md).
- [Event Storming board](https://miro.com/app/board/uXjVHu7F0ng=).
- [Architecture and domain invariants](references/architecture.md).

## Contributing

Contributions are welcome - see [CONTRIBUTING.md](CONTRIBUTING.md)
for contribution guidelines and the CLA.

## License

Apache 2.0.
