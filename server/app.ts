// Puts the server together: the interface's files, the API, live updates and the outside connections.
import path from 'node:path';
import cookie from '@fastify/cookie';
import compress from '@fastify/compress';
import serveStatic from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import {
  COLLS,
  isColl,
  isOnBoard,
  levelIn,
  mayChange,
  maySee,
  TEAM_BOARD,
  type AreaId,
  type BoardDoc,
  type Coll,
  type Docs,
} from '../shared/model.ts';
import { accounts, actorOf, hashToken, newToken, publicView, type User } from './accounts.ts';
import type { Config } from './config.ts';
import { openDb, Problem, type Row } from './db.ts';
import { openStore, type Reader } from './docs.ts';
import { figma } from './figma.ts';
import { live } from './live.ts';
import { mcp, PERMS } from './mcp.ts';
import { pictures } from './pictures.ts';
import { isSigned, same } from './signing.ts';
import { spotify } from './spotify.ts';
import { tomato } from './tomato.ts';
import { weather } from './weather.ts';
import { receiveWhatsapp } from './whatsapp.ts';

const DIST = path.join(import.meta.dirname, '../dist');
const MB = 1024 * 1024;
const MONTH = 30 * 24 * 60 * 60;
/** Finds boards by id. */
async function boardsIn(db: Reader) {
  const boards = new Map<string, BoardDoc>((await db.all('boards')).map((b) => [b.id, b]));
  return (id: string) => boards.get(id);
}
type Params = Record<string, string>;
const NOT_ALLOWED = () => new Problem(403, 'You can’t change that. A super admin can give you access.');

export async function createApp(cfg: Config) {
  const db = await openDb(cfg);
  const store = openStore(db);
  const acc = accounts(db);
  const pics = pictures(cfg);
  const streams = live(store, () => boardsIn(store));
  const fig = figma(cfg, db, store, pics.save);
  const tom = tomato(cfg, db, store, async (who) => (await acc.userById(who))?.name ?? who ?? '');
  const sky = weather(cfg);
  const music = spotify(cfg, db);
  const agentCall = mcp(store, acc.people);

  const secure = cfg.publicUrl.startsWith('https:');
  const HEADERS: Record<string, string> = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'same-origin',
    'content-security-policy':
      "default-src 'self'; img-src 'self' data: blob: https://i.scdn.co; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    ...(secure && { 'strict-transport-security': 'max-age=31536000' }),
  };

  // Agent addresses hold a secret, so requests are never logged.
  const log = (what: string, e: unknown) => cfg.quiet || console.log(new Date().toISOString(), what, e instanceof Error ? e.stack : e);
  // One proxy is trusted, so the address it adds is used and anything a visitor adds is not.
  const app = Fastify({ bodyLimit: MB, trustProxy: cfg.trustProxy && ((_address, hop) => hop < 1), forceCloseConnections: true });
  await app.register(cookie);
  await app.register(compress);
  app.addHook('onRequest', async (_req, reply) => void reply.headers(HEADERS));
  app.setErrorHandler((e: Error & { statusCode?: number }, _req, reply) => {
    if (e instanceof Problem) return reply.code(e.status).send({ error: e.message });
    if (e.statusCode && e.statusCode < 500)
      return reply.code(e.statusCode).send({ error: e.statusCode === 413 ? 'That’s too big.' : 'That couldn’t be read.' });
    log('error', e);
    return reply.code(500).send({ error: 'Something went wrong. Try again.' });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'There’s nothing here.' }));

  /* Who is asking */
  function fromHere(req: FastifyRequest) {
    const { origin, host } = req.headers;
    if (!origin) return req.headers['sec-fetch-site'] !== 'cross-site';
    if (cfg.publicUrl) return origin === new URL(cfg.publicUrl).origin;
    return URL.canParse(origin) && new URL(origin).host === host;
  }
  async function signedIn(req: FastifyRequest): Promise<User> {
    const me = await acc.session(req.cookies.basil);
    if (!me) throw new Problem(401, 'Sign in again to continue.');
    return me;
  }
  async function superAdmin(req: FastifyRequest) {
    const me = await signedIn(req);
    if (me.role !== 'admin') throw new Problem(403, 'Only a super admin can do that.');
    return me;
  }
  async function mustChange(req: FastifyRequest, area: AreaId) {
    if (levelIn(actorOf(await signedIn(req)), area) < 2) throw NOT_ALLOWED();
  }
  const setCookie = (reply: FastifyReply, token: string) =>
    reply.setCookie('basil', token, { path: '/', httpOnly: true, sameSite: 'lax', secure, maxAge: token ? MONTH : 0 });
  async function enter(reply: FastifyReply, u: User) {
    setCookie(reply, await acc.startSession(u.id));
    return { ok: true };
  }

  /* Pages and pictures */
  await app.register(serveStatic, {
    root: DIST,
    setHeaders: (reply, file) =>
      void reply.header(
        'cache-control',
        file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      ),
  });
  app.get('/health', async () => ({ ok: true }));
  app.get('/files/:name', async (req, reply) => {
    await signedIn(req);
    const { type, file } = await pics.open((req.params as Params).name!);
    return reply.type(type).header('cache-control', 'private, max-age=31536000, immutable').send(file);
  });

  /* The API the interface uses */
  await app.register(
    async (api) => {
      const body = (req: FastifyRequest) => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});
      api.addContentTypeParser(/^image\//, { parseAs: 'buffer', bodyLimit: 20 * MB }, (_req, b, done) => done(null, b));
      api.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: 20 * MB }, (_req, b, done) => done(null, b));
      api.addHook('onRequest', async (req, reply) => {
        reply.header('cache-control', 'no-store');
        if (req.method !== 'GET' && !fromHere(req)) throw new Problem(403, 'That request came from another site.');
      });

      api.get('/session', async (req) => {
        const me = await acc.session(req.cookies.basil);
        return { basil: true, first: !(await acc.count()), user: me && publicView(me) };
      });
      api.post('/setup', async (req, reply) => enter(reply, await acc.setup(body(req))));
      api.post('/login', async (req, reply) => enter(reply, await acc.login(body(req), req.ip)));
      api.post('/join', async (req, reply) => {
        const u = await acc.join(body(req));
        streams.reload();
        return enter(reply, u);
      });
      api.post('/reset', async (req, reply) => {
        const u = await acc.reset(body(req));
        streams.cut(u.id);
        return enter(reply, u);
      });
      api.post('/logout', async (req, reply) => {
        await acc.endSession(req.cookies.basil);
        setCookie(reply, '');
        return { ok: true };
      });

      api.get('/state', async (req) => {
        const me = await signedIn(req);
        const [people, find, ...lists] = await Promise.all([acc.people(), boardsIn(store), ...COLLS.map((c) => store.all(c, me.id))]);
        const visible = (c: Coll, i: number) => lists[i]!.filter((d) => maySee(actorOf(me), c, d, find));
        return {
          me: publicView(me),
          people: people.map((p) => (me.role === 'admin' ? p : { ...p, email: undefined })),
          docs: Object.fromEntries(COLLS.map((c, i) => [c, visible(c, i)])),
          server: { figma: !!fig, whatsapp: !!cfg.whatsappSecret, tomato: tom.on, weather: !!sky, spotify: await music?.state(me.id) },
        };
      });
      api.get('/events', async (req, reply) => {
        const me = await signedIn(req);
        reply.hijack();
        reply.raw.writeHead(200, {
          ...HEADERS,
          'content-type': 'text/event-stream',
          'cache-control': 'no-store',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        });
        streams.add(reply.raw, actorOf(me));
      });

      api.get('/weather', async (req) => {
        await signedIn(req);
        if (!sky) throw new Problem(404, 'The weather isn’t set up.');
        return sky((req.query as Params).at ?? '');
      });
      await api.register(
        async (part) => {
          const player = () => {
            if (!music) throw new Problem(404, 'Spotify isn’t set up.');
            return music;
          };
          part.get('/sign-in', async (req, reply) => {
            const me = await signedIn(req);
            return reply.redirect(player().signIn(me.id));
          });
          part.get('/back', async (req, reply) => {
            const me = await signedIn(req);
            await player().signedIn(me.id, req.query as Params);
            return reply.redirect('/');
          });
          part.get('/now', async (req) => ({ track: await player().now((await signedIn(req)).id) }));
          part.get('/search', async (req) => ({ tracks: await player().search((await signedIn(req)).id, (req.query as Params).q ?? '') }));
          part.post('/steer', async (req) => player().steer((await signedIn(req)).id, body(req)));
        },
        { prefix: '/spotify' },
      );

      /* Every document is saved through here, so nobody can pretend to be someone else. */
      function collOf(req: FastifyRequest) {
        const { coll, id } = req.params as { coll: string; id: string };
        if (!isColl(coll)) throw new Problem(404, 'There’s nothing here.');
        return { coll, id };
      }
      const finderFor = async (w: Reader, coll: Coll) => (isOnBoard(coll) ? boardsIn(w) : () => undefined);
      /** Who sees a board follows from who may open it, so after that changes everyone reads again. */
      const reopened = (coll: Coll) => coll === 'boards' && streams.reload();
      async function write(req: FastifyRequest, part: boolean) {
        const me = await signedIn(req);
        const { coll, id } = collOf(req);
        const find = await finderFor(store, coll);
        const doc = await store.change(async (w) => {
          const old = (await w.get(coll, id, me.id)) as Partial<Record<string, unknown>> | null;
          if (part && !old) throw new Problem(404, 'That was deleted by someone else.');
          const d: Record<string, unknown> = part ? { ...old, ...body(req) } : { ...body(req) };
          if (coll === 'tickets')
            Object.assign(d, old ? { no: old.no, by: old.by } : { no: await w.ticketNo(d.no as string, id), by: me.id });
          if (coll === 'items' || coll === 'myitems') d.by = old ? old.by : me.id;
          if (coll === 'notes' || coll === 'mynotes') {
            d.owner = coll === 'notes' && old ? old.owner : me.id;
            d.by = me.id;
          }
          if (coll === 'feedback' && old) Object.assign(d, { who: old.who, src: old.src });
          else if (coll === 'feedback' && d.src === 'review') d.who = me.id;
          if (coll === 'comments' || coll === 'letters' || coll === 'likes') d.who = old ? old.who : me.id;
          if (coll === 'projects' || coll === 'boards') d.by = old ? old.by : id === TEAM_BOARD.id ? '' : me.id;
          if (!mayChange(actorOf(me), coll, old, { ...d, id }, find)) throw NOT_ALLOWED();
          return w.save(coll, id, d as unknown as Omit<Docs[Coll], 'id'>, me.id);
        });
        reopened(coll);
        return { doc };
      }
      api.put('/docs/:coll/:id', (req) => write(req, false));
      api.patch('/docs/:coll/:id', (req) => write(req, true));
      api.delete('/docs/:coll/:id', async (req) => {
        const me = await signedIn(req);
        const { coll, id } = collOf(req);
        const find = await finderFor(store, coll);
        await store.change(async (w) => {
          const old = await w.get(coll, id, me.id);
          if (old && !mayChange(actorOf(me), coll, old, null, find)) throw NOT_ALLOWED();
          const note = coll === 'notes' && (old as Docs['notes'] | null);
          if (note && note.owner !== me.id && me.role !== 'admin')
            throw new Problem(403, 'Only the person who wrote this note, or a super admin, can remove it.');
          if (coll === 'boards')
            for (const c of ['items', 'notes'] as const) for (const x of await w.all(c)) if (x.b === id) await w.drop(c, x.id);
          await w.drop(coll, id, me.id);
        });
        reopened(coll);
        return { ok: true };
      });

      /* Where someone's pointer is on a board. It is passed on to whoever else may see that board, and never saved. */
      api.post('/here', async (req) => {
        const me = await signedIn(req);
        const b = body(req);
        const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
        const board = typeof b.board === 'string' ? b.board : '';
        const view = b.view as Record<string, unknown> | undefined;
        await streams.here(me.id, {
          board,
          x: n(b.x),
          y: n(b.y),
          ...(view && { view: { x: n(view.x), y: n(view.y), zoom: n(view.zoom) } }),
          ...(b.call != null && { call: n(b.call) }),
        });
        return { ok: true };
      });

      api.post('/files', async (req) => {
        await signedIn(req);
        if (!Buffer.isBuffer(req.body)) throw new Problem(400, 'Use a PNG, JPG, WebP or GIF picture.');
        return { url: await pics.save(req.body) };
      });
      api.post('/figma/capture', async (req) => {
        await mustChange(req, 'reviews');
        if (!fig) throw new Problem(400, 'Figma isn’t connected yet. Ask a super admin.');
        const b = body(req);
        return fig.capture({
          key: String(b.key ?? ''),
          node: String(b.node ?? ''),
          picture: b.picture !== false,
          comments: b.comments !== false,
        });
      });

      api.patch('/me', async (req) => {
        const me = await signedIn(req);
        const { name, face } = body(req);
        if (name !== undefined) await acc.rename(me, name);
        if (face !== undefined) await acc.setFace(me, face);
        streams.reload();
        return { ok: true };
      });
      api.post('/me/password', async (req, reply) => {
        const me = await signedIn(req);
        await acc.changePassword(me, body(req));
        streams.cut(me.id);
        return enter(reply, me);
      });

      /* Super admins only */
      api.register(async (admin) => {
        admin.addHook('preHandler', async (req) => void (await superAdmin(req)));
        const id = (req: FastifyRequest) => (req.params as Params).id!;
        const goodPerms = (v: unknown) => JSON.stringify(PERMS.filter((p) => Array.isArray(v) && v.includes(p)));
        const agentView = (a: Row) => ({ id: a.id, name: a.name, perms: a.perms, at: a.at, used: a.used });

        admin.post('/invites', async (req) => ({ token: await acc.invite(body(req)) }));
        admin.post('/people/:id/reset', async (req) => ({ token: await acc.resetLink(id(req)) }));
        admin.patch('/people/:id', async (req) => {
          const b = body(req);
          await acc.setPerson(id(req), b);
          if (b.off) streams.cut(id(req));
          const now = await acc.userById(id(req));
          if (now) streams.allow(actorOf(now));
          streams.reload();
          return { ok: true };
        });
        admin.get('/agents', async () => ({ agents: (await db.query('SELECT * FROM agents ORDER BY at')).map(agentView) }));
        admin.post('/agents', async (req) => {
          const b = body(req);
          const name = String(b.name ?? '')
            .replaceAll('\0', '')
            .trim()
            .slice(0, 60);
          if (!name) throw new Problem(400, 'Name the agent.');
          const token = newToken();
          await db.query('INSERT INTO agents (id, name, hash, perms) VALUES ($1, $2, $3, $4)', [
            `a_${newToken().slice(0, 12)}`,
            name,
            hashToken(token),
            goodPerms(b.perms),
          ]);
          return { token };
        });
        admin.patch('/agents/:id', async (req) => {
          await db.query('UPDATE agents SET perms = $1 WHERE id = $2', [goodPerms(body(req).perms), id(req)]);
          return { ok: true };
        });
        admin.delete('/agents/:id', async (req) => {
          await db.query('DELETE FROM agents WHERE id = $1', [id(req)]);
          return { ok: true };
        });
      });
    },
    { prefix: '/api' },
  );

  /* Outside connections read the raw body, because signatures cover its exact bytes. */
  await app.register(async (outside) => {
    outside.removeAllContentTypeParsers();
    outside.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, b, done) => done(null, b));
    const parse = (req: FastifyRequest) => {
      try {
        const v = JSON.parse(String(req.body)) as any;
        if (v && typeof v === 'object') return v;
      } catch {
        /* said below */
      }
      throw new Problem(400, 'Send JSON.');
    };
    const signed = (secret: string, req: FastifyRequest, header: string) => {
      if (!Buffer.isBuffer(req.body) || !isSigned(secret, req.body, req.headers[header])) throw new Problem(401, 'Wrong signature.');
      return parse(req);
    };

    outside.get('/hooks/whatsapp', async (req, reply) => {
      const q = req.query as Params;
      if (!cfg.whatsappVerify || !same(q['hub.verify_token'] ?? '', cfg.whatsappVerify)) throw new Problem(403, 'Wrong verify token.');
      return reply.type('text/plain').send(String(q['hub.challenge'] ?? '').replace(/[^\w-]/g, ''));
    });
    outside.post('/hooks/whatsapp', async (req) => {
      await receiveWhatsapp(cfg, store, signed(cfg.whatsappSecret, req, 'x-hub-signature-256'));
      return { ok: true };
    });
    outside.post('/hooks/tomato', async (req) => {
      if (!(await tom.receive(signed(cfg.tomatoSecret, req, 'x-basil-signature')))) throw new Problem(404, 'No ticket matches.');
      return { ok: true };
    });
    outside.post('/hooks/figma', async (req) => {
      const b = parse(req);
      if (!cfg.figmaPasscode || !same(b.passcode ?? '', cfg.figmaPasscode)) throw new Problem(401, 'Wrong passcode.');
      if (fig && b.event_type === 'FILE_COMMENT' && (await fig.files()).includes(b.file_key))
        fig.sync(b.file_key).catch((e) => log('figma', e.message));
      return { ok: true };
    });

    const agent = async (req: FastifyRequest, reply: FastifyReply) => {
      const token = (req.params as Params).token || /^Bearer (.+)$/i.exec(req.headers.authorization ?? '')?.[1];
      const [a] = token ? await db.query('SELECT * FROM agents WHERE hash = $1', [hashToken(token)]) : [];
      if (!a) throw new Problem(401, 'Unknown agent.');
      if (req.method !== 'POST') return reply.code(405).header('allow', 'POST').send();
      await db.query("UPDATE agents SET used = now() WHERE id = $1 AND (used IS NULL OR used < now() - interval '1 minute')", [a.id]);
      const who = { name: a.name, perms: a.perms };
      const b = parse(req);
      if (!Array.isArray(b)) {
        const out = await agentCall(who, b);
        return out ?? reply.code(202).send();
      }
      const out = [];
      for (const x of b.slice(0, 50)) out.push(await agentCall(who, x));
      const answers = out.filter(Boolean);
      return answers.length ? answers : reply.code(202).send();
    };
    outside.route({ method: ['GET', 'POST', 'DELETE'], url: '/mcp', handler: agent });
    outside.route({ method: ['GET', 'POST', 'DELETE'], url: '/mcp/:token', handler: agent });
  });

  /* Work that happens by itself */
  const timers = [
    setInterval(streams.keepAlive, 25_000),
    setInterval(() => tom.flush().catch((e) => log('tomato', e)), 5000),
    setInterval(async () => {
      for (const key of (await fig?.files().catch(() => [])) ?? []) await fig!.sync(key).catch((e) => log('figma', e.message));
    }, cfg.figmaMinutes * 60_000),
  ];
  timers.forEach((t) => t.unref());
  app.addHook('preClose', async () => {
    timers.forEach(clearInterval);
    streams.closeAll();
  });
  app.addHook('onClose', () => db.close());

  await app.ready();
  return { app, db, store, acc, fig, tom, music };
}
export type Basil = Awaited<ReturnType<typeof createApp>>;
