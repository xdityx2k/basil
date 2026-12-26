# Basil

A tracker for the design team: goals, private tasks and notes, tickets, design reviews with comments from Figma, and a log of every decision.

It is one Node process with no packages to install and no build step. Data is one SQLite file and a folder of pictures.

## Run it

Needs Node 22.13 or newer.

```
npm start          # http://localhost:3000
npm run demo       # the same, filled with example tickets
npm test
```

The first account made is the super admin. Open Basil yourself before sharing its address. Everyone after that joins with an invite link from Settings, People.

## Deploy it

```
cp .env.example .env      # set PUBLIC_URL at least
docker compose up -d --build
```

- Put it behind HTTPS and set `PUBLIC_URL`. Set `TRUST_PROXY=1` if your proxy adds `X-Forwarded-For`.
- Don't buffer `/api/events`. It is a long-lived event stream.
- Run one copy. Live updates and SQLite both assume a single process, which is plenty for one team.
- Allow 20 MB request bodies, for pictures.
- `/health` answers when it's up.
- Back up `DATA_DIR`. For a safe copy while running: `sqlite3 basil.db ".backup copy.db"`, plus the `files` folder.

## Roles

| | User | Super admin |
|---|---|---|
| Tickets, reviews, tags, goals, team notes | yes | yes |
| Remove a team note someone else wrote | no | yes |
| Invite, change roles, remove access, new password links | no | yes |
| Connect agents | no | yes |

Tasks and "Only you" notes are never sent to anyone else, a super admin included. They are readable in the database file.

There is no email sending. Invite and new password links are copied from Settings and sent by hand.

## Connect things

**Figma.** Set `FIGMA_TOKEN`. Pasting a frame link in a review saves a picture of the frame and its comments. Basil then checks files on open tickets every few minutes and pins new comments on the right round. Comments elsewhere in those files go to the inbox. Basil never writes to Figma. Tokens expire, so plan to renew it.

**WhatsApp.** Set the three `WHATSAPP_` values and point a Cloud API webhook at `/hooks/whatsapp`. People forward messages to that number and they land in the inbox. Meta's API can't join an existing group. Until this is set up, people paste messages into the inbox.

**Agents.** Settings, Connections gives each agent its own MCP address, `/mcp/<token>`. The same token works as a `Bearer` header on `/mcp`. Tools: `list_tickets`, `get_ticket`, `list_decisions`, `create_ticket`, `add_feedback`, `move_ticket`, each behind a permission. The address holds a secret, so keep `/mcp/` paths out of proxy logs.

**Tomato.** This part needs your input, because it was written without seeing Tomato's API. When a ticket marked for Tomato changes, Basil sends this to `TOMATO_WEBHOOK_URL` and retries until it gets a 2xx:

```json
{ "event": "ticket.changed",
  "ticket": { "basil": "DSN-24", "tomato": null, "title": "", "brief": "", "status": "In review",
              "stage": "feedback", "designer": "", "tags": [], "url": "" } }
```

Reply with `{ "id": "TOM-388" }` and Basil remembers it. To report back, post `{ "tomato": "TOM-388", "status": "In progress", "message": "optional" }` to `/hooks/tomato`. Both directions carry `x-basil-signature: sha256=<HMAC of the body with TOMATO_SECRET>`. The stage names are matched in `TOMATO` in `server/hooks.js` and `STAGES` in `web/js/store.js`.

## Where things are

```
server/app.js        routes, live updates, pictures
server/accounts.js   sign in, invites, roles
server/db.js         the database, and what each document may hold
server/figma.js      frames and comments
server/hooks.js      WhatsApp and Tomato
server/mcp.js        tools for agents
web/js/store.js      the data every screen reads
web/js/api.js        talks to this server
web/js/claude.js     the same app as a Claude artifact; not used here
web/js/pages/        one file for each screen
web/icons/           the 3D icons
```

The interface uses Preact and htm (both open source), bundled in `web/js/preact-htm.js`.
