# Basil

A tracker for the design team: goals, private tasks, tickets and requests from other teams, a thread in each ticket with its revisions, feedback, comments from Figma and decisions, optional projects and sprints, an overview of how the work is going, and shared boards that work like Miro.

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

A design goes through revisions. In the code a revision is a `round`. A ticket's conversation has one chapter for each revision, put together in `client/src/data/talk.ts` from three kinds of documents: `feedback` asks for a change and gets an outcome, `comments` just say something, and both can be answered with a comment that names them in `re`. `likes` are the reactions to any of them, to messages and to things on a board.

## Roles and access

There are two roles. A super admin can do everything, and is the only one who can invite people, change roles and access, connect agents, and remove a project or a board someone else made.

For each user, a super admin picks **No access**, **Can look** or **Can change** in five areas: Tickets, Reviews, Boards, Inbox and Team. Three presets fill these in: Designer, Other team and Can look. The areas and presets are in `shared/model.ts`, and the server checks them on every read, write and live update. The interface only hides what a person can't use. The Inbox area covers messages from outside. Conversations between people are readable only by the people in them, whatever their role.

People in other teams can still ask for a design when tickets are look-only. They can create a request, and a designer picks it up.

**Boards** also have their own list of people. A board is open to the team to look, comment or edit, or closed to it, and anyone can be added by name, even if boards are otherwise closed to them. The rules are `maySee` and `mayChange` in `shared/model.ts`.

Private tasks and each person's own board are never sent to anyone else, a super admin included. They are readable in the database file.

There is no email sending. Invite and new password links are copied from Settings and sent by hand.

## Connect things

**Figma.** Set `FIGMA_TOKEN`. Pasting a frame link when you share a round saves a picture of the frame and its comments. Basil then checks files on open tickets every few minutes and pins new comments on the right round. Comments elsewhere in those files go to the inbox. Basil never writes to Figma. Tokens expire, so plan to renew it.

**WhatsApp.** Set the three `WHATSAPP_` values and point a Cloud API webhook at `/hooks/whatsapp`. People forward messages to that number and they land in the inbox. Meta's API can't join an existing group. Until this is set up, people paste messages into the inbox.

**Agents.** Settings, Agents and apps gives each agent its own MCP address, `/mcp/<token>`. The same token works as a `Bearer` header on `/mcp`. Tools: `list_tickets`, `get_ticket`, `list_decisions`, `list_projects`, `create_ticket`, `add_feedback`, `add_comment`, `move_ticket`, each behind a permission. The address holds a secret, so keep `/mcp/` paths out of proxy logs.

**Weather.** Set `WEATHER_API` to an [Open-Meteo](https://open-meteo.com) address: your own server, theirs with a `WEATHER_KEY`, or the free one, which is not for commercial use. `.env.example` has all three.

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
client/src/where.ts    which app is open, and the place you left each one at
client/src/parts/      the dock, the sidebar and the small shared pieces
client/src/pages/      one file for each app or screen
tools/                 what draws the pictures and presses the records; not needed to run Basil
CREDITS.md             who made the music and the fonts
client/src/pages/home/  the home screen: record player and paper toss
client/src/pages/house/  the pet's house, its garden and the weather over it
client/src/pages/settings/  one file for each page of Settings
client/src/pages/TicketCalendar.tsx  tickets, sprints and ends of projects by day
client/src/pages/TeamMap.tsx  who is working on what, and with whom
client/src/pages/board/  the boards (see below)
client/src/thread/     conversations: messages, replies, reactions, outcomes
client/src/pet/        the pet that walks over everything (see below)
client/src/styles/     one file for each part of the interface
tools/                 draws the icons, the record player, the house, the paper toss room and the pets, and makes the music
```

The parts of a board, each in its own file in `client/src/pages/board/`:

- `camera.ts` is where you are looking. It moves and zooms one element, and knows where the board ends.
- `desk.ts` is what is on your desk: the tool in your hand, its settings, and what is chosen.
- `hands/` has one file for each thing a hand can do: pan, choose, move, size, draw, connect. `listen.ts` picks the one that fits.
- `commands.ts` is everything you can do to what is chosen. The keyboard (`keys.ts`), the bar over it and the right-click menu all call these.
- `looks.ts`, `lines.ts` and `ink.ts` work out what things, arrows and brush strokes look like.

The pet is a live 3D model. `tools/pets.py` saves each animal as one small file in `client/public/pets/`, and these files in `client/src/pet/` bring it to life:

- `walker.ts` decides what it does: walk, sit, sleep, eat, come to you. `world.ts` tells it where the floor, the dock and the cards are.
- `poses.ts` is how each of those looks, joint by joint, and `body.ts` adds what follows by itself: the weight of the coat, the ears and the tail.
- `paint.ts` draws it with WebGL. The fur is a texture on a few layers that move apart, so it can bend.
- `live.ts` does this in a worker (`live.worker.ts`), so a busy pet never holds up the page.

## Keep it fast

- `backdrop-filter` only on what opens over the page and closes again (`.glass` and `.menu`). The dock only looks like glass: blurring behind it was what made version 2 lag.
- Animate `transform` and `opacity` only. The dock grows in one loop that stops when nothing moves (`client/src/parts/magnify.ts`).
- Nothing may draw while nothing happens. Opening Basil and leaving it alone should cost no frames, except for the pet, which is drawn in a worker and only while it moves.
- Use `will-change` only on what really moves all the time. Version 12 had twice as many layers as this one, and that was its stutter.
- Lists and boards load small copies of pictures (`client/src/data/pictures.ts`).
- Read one thing from the store at a time (`useBasil((s) => s.tickets)`), so a change redraws only what shows it.
- The home screen arrives first. Right after it, the code of each app is fetched and the apps are built one at a time (`fetchAll` in `client/src/App.tsx`).
- An app you have opened stays built, so going back to it only has to show it.
- New and Search are built before anyone opens them. So is a ticket when the pointer rests on it (`nearly` in `client/src/where.ts`), and the list you came from stays built behind it.
- The board moves by changing one transform. A drag touches React only when it ends (`client/src/pages/board/hands/`).
- The pet and the paper toss load after the rest of the home screen, and the toss stops drawing when an app covers it. The pet is drawn away from the page, in a worker.
- A class name that is styled on its own belongs to one part of the interface. A shared one once threw the boards half off the screen.
- Move between screens with `go`, and use `press` for anything that only shows something. Both are in `client/src/nav.ts`.
- The pictures are drawn once, ahead of time, most of them in Blender. To draw them again: `pip install -r tools/requirements.txt`, then one of the `draw:` scripts, such as `npm run draw:icons`.
