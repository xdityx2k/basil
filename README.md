# Basil

A tracker for the design team: goals, private tasks, tickets and requests from other teams, a thread in each ticket with its design rounds, feedback, comments from Figma and decisions, optional projects and sprints, an overview of how the work is going, and shared boards with post-its.

| Part      | Built with                                   |
| --------- | -------------------------------------------- |
| Interface | React 19, TypeScript, Vite, Zustand, dnd-kit |
| Server    | Node.js, TypeScript, Fastify                 |
| Data      | PostgreSQL, plus a folder of pictures        |
| Tests     | Vitest                                       |

## Run it

Needs Node 22.18 or newer. Node runs the server's TypeScript directly, so only the interface is built.

```
npm install
npm run demo       # http://localhost:3000, filled with example tickets
npm run dev        # the same with live reload, at http://localhost:5173
npm test
```

Without `DATABASE_URL`, Basil runs PostgreSQL inside its own process ([PGlite](https://pglite.dev)) and keeps it in `./data`. That is for trying it out. To run the tests against a real server, set `TEST_DATABASE_URL` to an empty database.

The first account made is the super admin. Open Basil yourself before sharing its address. Everyone after that joins with an invite link from Settings, People.

## Deploy it

```
cp .env.example .env      # set PUBLIC_URL and POSTGRES_PASSWORD at least
docker compose up -d --build
```

Or, with your own PostgreSQL: `npm ci && npm run build`, set `DATABASE_URL`, then `npm start`. Tables are created and updated when Basil starts.

- Put it behind HTTPS and set `PUBLIC_URL`. Set `TRUST_PROXY=1` if your proxy adds `X-Forwarded-For`.
- Don't buffer `/api/events`. It is a long-lived event stream.
- Run one copy. Live updates are announced inside one process, which is plenty for one team. To run more, announce changes with PostgreSQL's `LISTEN`/`NOTIFY` in `server/live.ts`.
- Allow 20 MB request bodies, for pictures.
- `/health` answers when it's up.
- Back up the database and `DATA_DIR/files`.

## Versions

Every version is a tag in this repository. `git checkout v2` shows version 2 as it was, and `CHANGELOG.md` says what changed. Version 2 kept its data in SQLite, so going back to it starts with an empty database.

## How work is organised

A project holds sprints and tickets, a sprint holds tickets, and a ticket holds each person's own tasks. Every level is optional: a ticket can stand alone, and so can a sprint or a task. A ticket in a project's sprint is always in that project too (`placed` in `client/src/data/work.ts`). Tasks are private, even inside a shared ticket.

A design goes through iterations. In the code an iteration is a `round`.

## Roles and access

There are two roles. A super admin can do everything, and is the only one who can invite people, change roles and access, connect agents, and remove a project or a board someone else made.

For each user, a super admin picks **No access**, **Can look** or **Can change** in five areas: Tickets, Reviews, Boards, Inbox and Overview. Three presets fill these in: Designer, Other team and Can look. The areas and presets are in `shared/model.ts`, and the server checks them on every read, write and live update. The interface only hides what a person can't use. The Inbox area covers messages from outside. Conversations between people are readable only by the people in them, whatever their role.

People in other teams can still ask for a design when tickets are look-only. They can create a request, and a designer picks it up.

**Boards** also have their own list of people. A board is open to the team to look or edit, or closed to it, and anyone can be added by name, even if boards are otherwise closed to them. The rules are `maySee` and `mayChange` in `shared/model.ts`.

Private tasks and each person's own board are never sent to anyone else, a super admin included. They are readable in the database file.

There is no email sending. Invite and new password links are copied from Settings and sent by hand.

## Connect things

**Figma.** Set `FIGMA_TOKEN`. Pasting a frame link when you share a round saves a picture of the frame and its comments. Basil then checks files on open tickets every few minutes and pins new comments on the right round. Comments elsewhere in those files go to the inbox. Basil never writes to Figma. Tokens expire, so plan to renew it.

**WhatsApp.** Set the three `WHATSAPP_` values and point a Cloud API webhook at `/hooks/whatsapp`. People forward messages to that number and they land in the inbox. Meta's API can't join an existing group. Until this is set up, people paste messages into the inbox.

**Agents.** Settings, Agents and apps gives each agent its own MCP address, `/mcp/<token>`. The same token works as a `Bearer` header on `/mcp`. Tools: `list_tickets`, `get_ticket`, `list_decisions`, `list_projects`, `create_ticket`, `add_feedback`, `add_comment`, `move_ticket`, each behind a permission. The address holds a secret, so keep `/mcp/` paths out of proxy logs.

**Weather.** Set `WEATHER_CONTACT` to an email or website. MET Norway's free service asks every app to say who it is.

**Spotify.** Set `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`, and add `PUBLIC_URL/api/spotify/back` as a redirect address in Spotify's dashboard. Each person connects their own account from the home screen. Playing and pausing needs Spotify Premium.

**Tomato.** This part needs your input, because it was written without seeing Tomato's API. When a ticket marked for Tomato changes, Basil sends this to `TOMATO_WEBHOOK_URL` and retries until it gets a 2xx:

```json
{
  "event": "ticket.changed",
  "ticket": {
    "basil": "DSN-24",
    "tomato": null,
    "title": "",
    "brief": "",
    "status": "In review",
    "stage": "feedback",
    "designer": "",
    "tags": [],
    "url": ""
  }
}
```

Reply with `{ "id": "TOM-388" }` and Basil remembers it. To report back, post `{ "tomato": "TOM-388", "status": "In progress", "message": "optional" }` to `/hooks/tomato`. Both directions carry `x-basil-signature: sha256=<HMAC of the body with TOMATO_SECRET>`. The stage names are matched in `STAGES` in `shared/model.ts`, and the messages are in `server/tomato.ts`.

## Where things are

```
shared/model.ts        what Basil stores, used by both sides
server/app.ts          routes
server/docs.ts         saving, and what each document may hold
server/db.ts           PostgreSQL and its migrations
server/accounts.ts     sign in, invites, roles
server/live.ts         live updates
server/figma.ts        frames and comments
server/whatsapp.ts     forwarded messages
server/tomato.ts       tickets to and from Tomato
server/mcp.ts          tools for agents
server/weather.ts      the weather, kept until it changes
server/spotify.ts      what each person is playing
shared/pet.ts          how the pet eats, grows and gets hungry
client/src/data/       the store every screen reads, and how it saves
client/src/data/claude.ts   the same app as a Claude artifact; not used on a server
client/src/windows.ts  which windows are open, where they are and what each one shows
client/src/parts/      windows, the menu bar, the dock, the sidebar and the small shared pieces
client/src/pages/      one file for each app or screen
client/src/pages/home/  the desktop: widgets, the pet, paper toss
client/src/pages/board/  the boards: camera, gestures, sharing, live pointers
client/src/styles/     one file for each part of the interface
client/public/icons/   the dock icons, drawn by tools/icons.mjs
```

## Keep it fast

- `backdrop-filter` only on Search and New, which nothing moves behind. The dock only looks like glass: blurring behind it was what made version 2 lag.
- Animate `transform` and `opacity` only. The dock's wave sets one transform for each tile, once a frame.
- Lists and boards load small copies of pictures (`client/src/data/pictures.ts`).
- Read one thing from the store at a time (`useBasil((s) => s.tickets)`), so a change redraws only what shows it.
- Every app stays built while its window is closed (`Windows` in `client/src/App.tsx`), so opening one only has to show it. Moving a window changes one transform (`client/src/parts/Window.tsx`).
- New and Search are built before anyone opens them.
- The board moves by changing one transform. A drag touches React only when it ends (`client/src/pages/board/gestures.ts`).
- Three.js, the pet and the paper toss load only when their widgets are on the home screen, and stop drawing when a window covers them.
- A class name that is styled on its own belongs to one part of the interface. A shared one once threw the boards half off the screen.
- Move between screens with `go`, and use `press` for anything that only shows something. Both are in `client/src/nav.ts`.
- The icons are drawn once, ahead of time. To redraw them: `npm i --no-save playwright && npx playwright install chromium && npm run icons`.
