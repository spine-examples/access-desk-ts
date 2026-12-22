# Access Desk web client

The page people work in Access Desk through, built with React and Vite. It is
the frontend, and calls the backend: the gateway and the application server
behind it.

| Page                | What it does                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `/sign-in`          | Signs a person in through Google.                                                                            |
| `/`                 | Shows a member their access that ends or starts soon, their open requests, and the requests that ended last. |
| `/catalog`          | Lists the resources of the organization, shows the one the member picks, then requests access to it.         |
| `/requests`         | Lists the member's open requests, shows the one the member picks, and cancels one that is pending.           |
| `/requests/history` | Lists the member's requests that ended, and shows the one the member picks.                                  |
| `/access`           | Lists the member's active and scheduled access, and requests the extension of an active one.                 |
| `/access/history`   | Lists the member's access that ended or was revoked.                                                         |

A signed-out person is sent to `/sign-in`, and comes back to the page they
opened once they sign in. A person in no organization is told so, and may sign
out.

The address keeps the filters of a list and the item picked in it, so a link
and the back button bring them back.

## Configuration

The web client reads the address of the backend (`apiUrl`) when it opens, not when
it is built. Before anything else, it fetches `/config.json` from its own
address:

```json
{
  "apiUrl": "https://<ACCESS_DESK_API_HOST>:<ACCESS_DESK_API_PORT>"
}
```

Without that answer, the page does not start.

If the address were baked into the build, each environment would need a build
of its own. Read at runtime, it lets one build run at any address.

Each server of the web client answers `/config.json` in its own way:

- the development server gives its own address and forwards the calls to the
  gateway running on this machine, so `ACCESS_DESK_API_HOST` and `_PORT` are
  not used there;
- a hosting service gives the address of the backend, from `ACCESS_DESK_API_HOST`
  and `ACCESS_DESK_API_PORT`, as [`deploy/README.md`](../../deploy/README.md)
  lays it out on this machine.

## Signing in and session

People sign in through Google with PKCE. Before sending the browser to Google,
the web client saves a one-time secret, and the backend accepts the code Google
sends back only together with that secret. A stolen code alone signs nobody in.

After signing in, the backend gives the web client a session token. The web client
keeps it in the browser tab and checks it with the backend each time the page
opens. The token lasts eight hours or until the person signs out, and closing
the tab forgets it.

A session that ends while the page is open leads the person to `/sign-in` with
the reason.

## Reading data

The web client calls the backend through the framework's gRPC-Web client and
its React bindings: one client per session, scoped to the person's
organization, with the session token on every call.

One subscription brings the changes of the member's catalog, requests, and
grants while the member's pages are open. The lists are read once it is on, and
again after a gap in the changes. A notice above the page says when the changes
stopped coming, and offers to reconnect.

## Sending commands

Before a command goes out, the page subscribes to the event and the rejections
it may end with. The backend lets a member watch only the outcomes of their own
commands. The further course of a request, from its checks to a manager's
decision, shows in the member's requests.

After a failed connection it is uncertain how the command ended, so the page
asks the person to check before sending it again.

## Run it

1. Start PostgreSQL, the application server, and the gateway, as
   [`packages/app/README.md`](../app/README.md) tells.
2. Make a certificate for this machine, once, as [HTTPS](#https) tells.
3. Start the development server:

   ```sh
   pnpm --dir packages/web run dev
   ```

The development server reads four settings of `.env`, in the root of the
repository, and refuses to start without any of them or without the
certificate:

| Setting                                                | What it is for                                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `ACCESS_DESK_WEB_HOST`, `ACCESS_DESK_WEB_PORT`         | Where it serves the page, over HTTPS.                                                  |
| `ACCESS_DESK_GATEWAY_HOST`, `ACCESS_DESK_GATEWAY_PORT` | Where it passes the page's calls on, to `/auth/` and `/spine.client.`, to the gateway. |

## Run it without a backend

```sh
pnpm --dir packages/web run dev:standalone
```

The page then runs a mock of the backend in itself, so neither PostgreSQL nor
the servers need to run. The development server serves the page over HTTP at
`ACCESS_DESK_WEB_HOST` and `ACCESS_DESK_WEB_PORT`, and reads no other setting
and no certificate.

Instead of Google, the sign-in page offers John Doe, a member of the made-up
organization Acme Corp. Loading the page again starts the records anew and keeps
John Doe signed in.

## HTTPS

The page is served over HTTPS, as in production. Make a certificate for this
machine once:

```sh
pnpm --dir packages/web run cert
```

It is kept in `.certs/`, which Git ignores, and is valid for `localhost` and
`127.0.0.1` only, so `ACCESS_DESK_WEB_HOST` and `ACCESS_DESK_API_HOST` must be
one of them. [`deploy/README.md`](../../deploy/README.md) uses the same
certificate. It is self-signed, so the browser warns about it once for each
address. A certificate this machine trusts, such as one `mkcert` makes, saves
the warnings.

Register `https://<ACCESS_DESK_WEB_HOST>:<ACCESS_DESK_WEB_PORT>/`, with the
trailing `/`, with Google as an authorized redirect address of the OAuth client.
