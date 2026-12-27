import { afterAll as after, beforeAll as before, test } from 'vitest';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp, type Basil } from '../server/app.ts';
import { readConfig } from '../server/config.ts';
import { fillDemo } from '../server/demo.ts';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const KEY = 'abcdefghijklmnopqrstuv';
let basil: Basil,
  base: string,
  outside: http.Server,
  tomatoDown = false,
  comments: object[] = [];
const asked: http.IncomingHttpHeaders[] = [];
const steered: string[] = [];
const sent: { raw: string; sig: unknown }[] = [];
const listen = (s: http.Server) =>
  new Promise<string>((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${(s.address() as { port: number }).port}`)));

// Stands in for Figma's API and for Tomato.
before(async () => {
  outside = http.createServer((q, r) => {
    const u = new URL(q.url!, 'http://x'),
      json = (d: unknown, s = 200) => {
        r.writeHead(s, { 'content-type': 'application/json' });
        r.end(JSON.stringify(d));
      };
    if (u.pathname === '/tomato') {
      let b = '';
      q.on('data', (c) => (b += c));
      q.on('end', () => {
        if (tomatoDown) return json({}, 500);
        sent.push({ raw: b, sig: q.headers['x-basil-signature'] });
        json({ id: 'TOM-900' });
      });
      return;
    }
    if (u.pathname === '/sky') {
      asked.push(q.headers);
      r.writeHead(200, { 'content-type': 'application/json', expires: new Date(Date.now() + 3_600_000).toUTCString() });
      return r.end(
        JSON.stringify({
          properties: {
            timeseries: [
              {
                time: '2026-12-26T00:00:00Z',
                data: {
                  instant: { details: { air_temperature: 21.4, wind_speed: 5, relative_humidity: 60 } },
                  next_1_hours: { summary: { symbol_code: 'lightrainshowers_night' } },
                },
              },
            ],
          },
        }),
      );
    }
    if (u.pathname === '/api/token') {
      let b = '';
      q.on('data', (c) => (b += c));
      q.on('end', () => {
        const form = new URLSearchParams(b);
        if (form.get('code') === 'bad') return json({}, 400);
        json({ access_token: 'song', refresh_token: 'keep-me-safe', expires_in: 3600 });
      });
      return;
    }
    if (u.pathname.startsWith('/me/player')) {
      if (q.headers.authorization !== 'Bearer song') return json({}, 401);
      steered.push(`${q.method} ${u.pathname}`);
      if (q.method !== 'GET') return r.writeHead(204).end();
      return json({ is_playing: true, item: { uri: 'spotify:track:1', name: 'Kesariya', artists: [{ name: 'Arijit Singh' }] } });
    }
    if (u.pathname === '/pic.png') {
      r.writeHead(200);
      return r.end(PNG);
    }
    if (q.headers['x-figma-token'] !== 'fig') return json({}, 403);
    if (u.pathname.endsWith('/comments')) return json({ comments: u.pathname.includes(KEY) ? comments : [] });
    if (u.pathname.endsWith('/nodes')) {
      const all: Record<string, object> = {
        '1:1': { x: 100, y: 100, width: 400, height: 800 },
        '1:2': { x: 200, y: 300, width: 50, height: 50 },
      };
      return json({
        nodes: Object.fromEntries(
          u.searchParams
            .get('ids')!
            .split(',')
            .map((i) => [i, all[i] ? { document: { absoluteBoundingBox: all[i] } } : null]),
        ),
      });
    }
    if (u.pathname.startsWith('/v1/images/')) return json({ images: { [u.searchParams.get('ids')!]: `http://${q.headers.host}/pic.png` } });
    json({}, 404);
  });
  const o = await listen(outside);
  basil = await createApp(
    readConfig({
      BASIL_MEMORY: '1',
      BASIL_QUIET: '1',
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      FIGMA_TOKEN: 'fig',
      FIGMA_API: o,
      FIGMA_WEBHOOK_PASSCODE: 'pass',
      WHATSAPP_APP_SECRET: 'wa',
      WHATSAPP_VERIFY_TOKEN: 'verify',
      WEATHER_CONTACT: 'design@example.com',
      WEATHER_API: `${o}/sky`,
      SPOTIFY_CLIENT_ID: 'id',
      SPOTIFY_CLIENT_SECRET: 'secret',
      SPOTIFY_ACCOUNTS: o,
      SPOTIFY_API: o,
      TOMATO_WEBHOOK_URL: o + '/tomato',
      TOMATO_SECRET: 'tom',
    }),
  );
  base = await basil.app.listen({ port: 0, host: '127.0.0.1' });
});
after(async () => {
  await basil.app.close();
  outside.close();
});

type Call = ReturnType<typeof as>;
const as =
  (cookie = '') =>
  async (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
    const raw = Buffer.isBuffer(body),
      r = await fetch(base + url, {
        method,
        headers: {
          cookie,
          ...(raw && { 'content-type': 'image/png' }),
          ...(!!body && !raw && { 'content-type': 'application/json' }),
          ...headers,
        },
        body: raw ? new Uint8Array(body as Buffer) : body ? JSON.stringify(body) : undefined,
      });
    return {
      status: r.status,
      body: (await r.json().catch(() => null)) as any,
      cookie: r.headers.get('set-cookie')?.split(';')[0],
      headers: r.headers,
    };
  };
const nobody = as();
let boss: Call, mira: Call, bossId: string, miraId: string;
const sig = (secret: string, raw: string) => 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');

test('the first account is the super admin, and only the first', async () => {
  assert.equal((await nobody('GET', '/api/session')).body.first, true);
  assert.equal((await nobody('POST', '/api/setup', { name: 'Boss', email: 'boss@example.com', password: 'short' })).status, 400);
  const r = await nobody('POST', '/api/setup', { name: 'Boss', email: 'Boss@Example.com', password: 'correct horse' });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie')!, /HttpOnly; SameSite=Lax/);
  boss = as(r.cookie);
  assert.equal((await nobody('POST', '/api/setup', { name: 'Two', email: 'two@example.com', password: 'correct horse' })).status, 403);
  const s = await boss('GET', '/api/state');
  assert.equal(s.body.me.role, 'admin');
  bossId = s.body.me.id;
});
test('people join by an invite that works once', async () => {
  const { token } = (await boss('POST', '/api/invites', {})).body;
  assert.equal(
    (await nobody('POST', '/api/join', { token: 'nope', name: 'M', email: 'm@example.com', password: 'correct horse' })).status,
    400,
  );
  const r = await nobody('POST', '/api/join', { token, name: 'Mira', email: 'mira@example.com', password: 'battery staple' });
  assert.equal(r.status, 200);
  mira = as(r.cookie);
  const s = (await mira('GET', '/api/state')).body;
  miraId = s.me.id;
  assert.equal(s.me.role, 'user');
  assert.equal(s.people[0].email, undefined);
  assert.equal((await nobody('POST', '/api/join', { token, name: 'X', email: 'x@example.com', password: 'battery staple' })).status, 400);
});
test('users cannot do a super admin’s work', async () => {
  for (const [m, u] of [
    ['POST', '/api/invites'],
    ['PATCH', '/api/people/' + bossId],
    ['POST', `/api/people/${bossId}/reset`],
    ['GET', '/api/agents'],
    ['POST', '/api/agents'],
  ] as const)
    assert.equal((await mira(m, u, m === 'GET' ? undefined : { role: 'user', name: 'x' })).status, 403, u);
  assert.equal((await boss('PATCH', '/api/people/' + bossId, { role: 'user' })).status, 400);
});
test('signed out, there is nothing to see', async () => {
  for (const u of ['/api/state', '/api/events']) assert.equal((await nobody('GET', u)).status, 401, u);
  assert.equal((await nobody('PUT', '/api/docs/tickets/x', { title: 'x' })).status, 401);
});
test('tasks and own notes stay private; tickets are shared', async () => {
  await boss('PUT', '/api/docs/tasks/k1', { text: 'secret', done: false });
  await boss('PUT', '/api/docs/mynotes/n1', { title: 'mine', blocks: [{ k: 'a', t: 'p', x: 'hi', evil: 1 }] });
  await boss('PUT', '/api/docs/tickets/a', { no: 'DSN-1', title: 'A', stage: 'brief', junk: 'x' });
  const s = (await mira('GET', '/api/state')).body.docs;
  assert.deepEqual(s.tasks, []);
  assert.deepEqual(s.mynotes, []);
  assert.equal(s.tickets[0].title, 'A');
  assert.equal(s.tickets[0].junk, undefined);
  await mira('DELETE', '/api/docs/tasks/k1');
  assert.equal((await boss('GET', '/api/state')).body.docs.tasks.length, 1);
  assert.equal((await boss('GET', '/api/state')).body.docs.mynotes[0].blocks[0].evil, undefined);
});
test('two tickets never share a number', async () => {
  const r = await mira('PUT', '/api/docs/tickets/b', { no: 'DSN-1', title: 'B', stage: 'brief' });
  assert.equal(r.body.doc.no, 'DSN-2');
  assert.equal((await mira('PATCH', '/api/docs/tickets/b', { no: 'DSN-1' })).body.doc.no, 'DSN-2');
});
test('saving cannot pretend to be someone else, or plant a script link', async () => {
  const f = (await mira('PUT', '/api/docs/feedback/f1', { t: 'a', r: 'r1', who: bossId, src: 'review', text: 'hey', ok: null })).body.doc;
  assert.equal(f.who, miraId);
  const r = (
    await mira('PUT', '/api/docs/rounds/r1', { t: 'a', title: 'R', img: 'https://evil.example/x.png', figma: 'javascript:alert(1)' })
  ).body.doc;
  assert.equal(r.img, undefined);
  assert.equal(r.figma, undefined);
  assert.equal((await mira('PUT', '/api/docs/people/x', { a: 1 })).status, 404);
});
test('team notes: anyone edits, only the writer or a super admin removes', async () => {
  await boss('PUT', '/api/docs/notes/t1', { title: 'Team', owner: miraId, blocks: [] });
  assert.equal((await mira('PATCH', '/api/docs/notes/t1', { title: 'Team 2' })).body.doc.owner, bossId);
  assert.equal((await mira('DELETE', '/api/docs/notes/t1')).status, 403);
  assert.equal((await boss('DELETE', '/api/docs/notes/t1')).status, 200);
});
test('other websites cannot act for you', async () => {
  assert.equal((await boss('PUT', '/api/docs/tags/x', { name: 'x' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await boss('PUT', '/api/docs/tags/x', { name: 'x', c: 1 }, { origin: base })).status, 200);
});
test('changes arrive live, private ones only at their owner', async () => {
  const c = new AbortController(),
    cookie = (await nobody('POST', '/api/login', { email: 'mira@example.com', password: 'battery staple' })).cookie;
  const r = await fetch(base + '/api/events', { headers: { cookie: cookie! }, signal: c.signal });
  let got = '';
  const read = (async () => {
    try {
      for await (const x of r.body!) got += Buffer.from(x);
    } catch {
      /* stopped */
    }
  })();
  await boss('PUT', '/api/docs/tasks/k2', { text: 'hidden words' });
  await boss('PUT', '/api/docs/goals/g1', { text: 'open words', who: bossId, day: '2026-12-26' });
  for (let i = 0; i < 50 && !got.includes('open words'); i++) await new Promise((x) => setTimeout(x, 20));
  c.abort();
  await read;
  assert.match(got, /open words/);
  assert.doesNotMatch(got, /hidden words/);
});
test('pictures: real images only, and only for people signed in', async () => {
  const r = await mira('POST', '/api/files', PNG);
  assert.match(r.body.url, /^\/files\/[0-9a-f]{32}\.png$/);
  assert.equal((await fetch(base + r.body.url)).status, 401);
  assert.equal((await mira('GET', r.body.url)).headers.get('content-type'), 'image/png');
  assert.equal((await mira('POST', '/api/files', Buffer.from('<svg onload="x"/>'))).status, 400);
  for (const u of ['/../server/app.js', '/%2e%2e/package.json', '/files/..%2fbasil.db', '/js/../../package.json'])
    assert.notEqual((await mira('GET', u)).status, 200, u);
});
test('Figma: a frame is captured with its comments in place', async () => {
  comments = [
    {
      id: '10',
      message: 'Too bright',
      created_at: '2026-01-01T10:00:00Z',
      user: { handle: 'Asha' },
      client_meta: { node_id: '1:1', node_offset: { x: 100, y: 400 } },
    },
    { id: '11', parent_id: '10', message: 'Agree', created_at: '2026-01-01T10:05:00Z', user: { handle: 'Ravi' }, client_meta: null },
    {
      id: '12',
      message: 'On a layer',
      created_at: '2026-01-01T11:00:00Z',
      user: { handle: 'Asha' },
      client_meta: { node_id: '1:2', node_offset: { x: 0, y: 0 } },
    },
    { id: '13', message: 'Elsewhere', created_at: '2026-01-01T12:00:00Z', user: { handle: 'Asha' }, client_meta: { x: 9000, y: 9000 } },
  ];
  const d = (await mira('POST', '/api/figma/capture', { key: KEY, node: '1:1' })).body;
  assert.match(d.img, /^\/files\//);
  assert.deepEqual([d.w, d.h], [400, 800]);
  assert.deepEqual(
    d.comments.map((c: any) => [c.id, c.x, c.y, c.re]),
    [
      ['10', 25, 50, ''],
      ['12', 25, 25, ''],
      ['11', undefined, undefined, '10'],
    ],
  );
  assert.equal((await mira('POST', '/api/figma/capture', { key: '../x', node: '1:1' })).status, 400);
});
test('Figma: new comments arrive by themselves, once', async () => {
  const link = `https://www.figma.com/design/${KEY}/File?node-id=1-1`;
  await boss('PUT', '/api/docs/rounds/fr', { t: 'a', title: 'Figma', figma: link, at: '2026-01-01T09:00:00Z' });
  await basil.fig!.sync(KEY);
  assert.equal((await boss('GET', '/api/state')).body.docs.messages.length, 0);
  comments.push(
    { id: '14', message: 'Now this', created_at: '2026-01-02T10:00:00Z', user: { handle: 'Asha' }, client_meta: { x: 300, y: 500 } },
    { id: '15', message: 'Off to the side', created_at: '2026-01-02T11:00:00Z', user: { handle: 'Asha' }, client_meta: { x: 9000, y: 0 } },
  );
  const hook = (passcode: string) => nobody('POST', '/hooks/figma', { event_type: 'FILE_COMMENT', passcode, file_key: KEY });
  assert.equal((await hook('wrong')).status, 401);
  assert.equal((await hook('pass')).status, 200);
  await basil.fig!.sync(KEY);
  await basil.fig!.sync(KEY);
  const s = (await boss('GET', '/api/state')).body.docs,
    f = s.feedback.filter((x: any) => x.id === 'fig-fr-14');
  assert.equal(f.length, 1);
  assert.deepEqual([f[0].x, f[0].y, f[0].who, f[0].src], [50, 50, 'Asha', 'Figma']);
  assert.deepEqual(
    s.messages.map((m: any) => m.text),
    ['Off to the side'],
  );
});
test('WhatsApp: signed messages reach the inbox once', async () => {
  const v = await fetch(base + '/hooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify&hub.challenge=123');
  assert.equal(await v.text(), '123');
  const body = {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '91', profile: { name: 'Kabir' } }],
                messages: [{ id: 'w1', from: '91', timestamp: '1767000000', type: 'text', text: { body: 'New icon please' } }],
              },
            },
          ],
        },
      ],
    },
    raw = JSON.stringify(body);
  assert.equal((await nobody('POST', '/hooks/whatsapp', body, { 'x-hub-signature-256': sig('bad', raw) })).status, 401);
  for (let i = 0; i < 2; i++)
    assert.equal((await nobody('POST', '/hooks/whatsapp', body, { 'x-hub-signature-256': sig('wa', raw) })).status, 200);
  const m = (await boss('GET', '/api/state')).body.docs.messages.filter((x: any) => x.src === 'WhatsApp');
  assert.equal(m.length, 1);
  assert.equal(m[0].who, 'Kabir');
});
test('Tomato: marked tickets are sent, retried, and answered', async () => {
  tomatoDown = true;
  await boss('PATCH', '/api/docs/tickets/a', { tom: 'TOM', stage: 'feedback' });
  await basil.tom.flush(new Date(Date.now() + 1e4));
  assert.equal(sent.length, 0);
  tomatoDown = false;
  await basil.tom.flush(new Date(Date.now() + 1e7));
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.sig, sig('tom', sent[0]!.raw));
  const t = JSON.parse(sent[0]!.raw).ticket;
  assert.deepEqual([t.basil, t.status, t.tomato], ['DSN-1', 'In review', null]);
  assert.equal((await basil.store.get('tickets', 'a'))!.tom, 'TOM-900');
  const body = { tomato: 'TOM-900', status: 'In progress' };
  assert.equal((await nobody('POST', '/hooks/tomato', body)).status, 401);
  assert.equal((await nobody('POST', '/hooks/tomato', body, { 'x-basil-signature': sig('tom', JSON.stringify(body)) })).status, 200);
  assert.equal((await basil.store.get('tickets', 'a'))!.tomState, 'In progress');
});
test('agents do only what they are allowed to', async () => {
  const { token } = (await boss('POST', '/api/agents', { name: 'Claude', perms: ['read', 'create', 'nonsense'] })).body,
    rpc = async (method: string, params?: object, id = 1) =>
      (await nobody('POST', '/mcp/' + token, { jsonrpc: '2.0', id, method, params })).body;
  assert.equal((await rpc('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion, '2025-06-18');
  assert.equal((await nobody('POST', '/mcp/' + token, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.deepEqual(
    (await rpc('tools/list')).result.tools.map((t: any) => t.name),
    ['list_tickets', 'get_ticket', 'list_decisions', 'list_projects', 'create_ticket'],
  );
  const made = JSON.parse(
    (await rpc('tools/call', { name: 'create_ticket', arguments: { title: 'From an agent', tags: ['Motion'] } })).result.content[0].text,
  );
  assert.deepEqual(made.tags, ['Motion']);
  await boss('PUT', '/api/docs/projects/onb', { name: 'Onboarding', team: [], at: '' });
  await boss('PUT', '/api/docs/sprints/log', { name: 'Login screens', project: 'onb', from: '2027-01-01', to: '2027-01-14' });
  const inSprint = JSON.parse(
    (await rpc('tools/call', { name: 'create_ticket', arguments: { title: 'OTP', sprint: 'login screens' } })).result.content[0].text,
  );
  assert.deepEqual([inSprint.project, inSprint.sprint], ['Onboarding', 'Login screens']);
  assert.equal((await rpc('tools/call', { name: 'move_ticket', arguments: { ticket: 'DSN-1', stage: 'done' } })).error.code, -32602);
  const id = (await boss('GET', '/api/agents')).body.agents[0].id;
  await boss('PATCH', '/api/agents/' + id, { perms: ['move'] });
  await rpc('tools/call', { name: 'move_ticket', arguments: { ticket: 'DSN-1', stage: 'refine' } });
  assert.equal((await basil.store.get('tickets', 'a'))!.stage, 'refine');
  await boss('DELETE', '/api/agents/' + id);
  assert.equal((await nobody('POST', '/mcp/' + token, { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 401);
});
test('new password links, and removing access', async () => {
  const { token } = (await boss('POST', `/api/people/${miraId}/reset`, {})).body;
  const r = await nobody('POST', '/api/reset', { token, password: 'a fresh password' });
  assert.equal(r.status, 200);
  assert.equal((await mira('GET', '/api/state')).status, 401);
  assert.equal((await nobody('POST', '/api/reset', { token, password: 'another password' })).status, 400);
  mira = as(r.cookie);
  const live = await fetch(base + '/api/events', { headers: { cookie: r.cookie! } });
  await boss('PATCH', '/api/people/' + miraId, { off: true });
  await live.text();
  assert.equal((await mira('GET', '/api/state')).status, 401);
  assert.equal((await nobody('POST', '/api/login', { email: 'mira@example.com', password: 'a fresh password' })).status, 403);
});
test('guessing a password is slowed down', async () => {
  let last;
  for (let i = 0; i < 11; i++) last = (await nobody('POST', '/api/login', { email: 'guess@example.com', password: 'wrong' })).status;
  assert.equal(last, 429);
});
test('the demo fills only an empty Basil', async () => {
  assert.equal(await fillDemo(basil.store), false);
});
test('the dock order is kept, and only for its owner', async () => {
  const c = as((await nobody('POST', '/api/login', { email: 'boss@example.com', password: 'correct horse' })).cookie),
    order = ['notes', 'today'];
  await c('PUT', '/api/docs/prefs/dock', { order });
  assert.deepEqual((await c('GET', '/api/state')).body.docs.prefs, [{ order, id: 'dock' }]);
});
test('changes made at the same moment all survive', async () => {
  const made = await Promise.all(
    Array.from({ length: 8 }, (_, i) => boss('PUT', `/api/docs/tickets/same${i}`, { title: `S${i}`, stage: 'brief' })),
  );
  assert.equal(new Set(made.map((r) => r.body.doc.no)).size, 8);
  await Promise.all([
    boss('PATCH', '/api/docs/tickets/same0', { title: 'New title' }),
    boss('PATCH', '/api/docs/tickets/same0', { brief: 'New brief' }),
  ]);
  const t = await basil.store.get('tickets', 'same0');
  assert.deepEqual([t!.title, t!.brief], ['New title', 'New brief']);
});

test('each person sees and changes only what a super admin allows', async () => {
  const access = { tickets: 1, reviews: 1, board: 0, inbox: 0, team: 0 };
  const { token } = (await boss('POST', '/api/invites', { team: 'marketing', access })).body;
  const joined = await nobody('POST', '/api/join', { token, name: 'Rhea', email: 'rhea@example.com', password: 'battery staple' });
  const rhea = as(joined.cookie);
  await boss('PUT', '/api/docs/items/i1', { kind: 'note', x: 0, y: 0, w: 200, h: 200, z: 1, text: 'Team only' });

  const { docs, me } = (await rhea('GET', '/api/state')).body;
  assert.equal(me.team, 'marketing');
  assert.ok(docs.tickets.length);
  assert.ok(!docs.items?.length && !docs.messages?.length);

  // She may ask for work, and correct what she asked for until a designer has it. Nothing else.
  const ask = '/api/docs/tickets/ask-1';
  const at = new Date().toISOString();
  const statusOf = async (method: string, url: string, body?: unknown) => (await rhea(method, url, body)).status;
  assert.equal(await statusOf('PUT', ask, { title: 'Poster', stage: 'brief', who: '', picked: null, from: 'marketing', at }), 200);
  assert.equal(await statusOf('PATCH', ask, { title: 'Big poster' }), 200);
  assert.equal(await statusOf('PATCH', ask, { stage: 'done' }), 403);
  assert.equal(await statusOf('PATCH', '/api/docs/tickets/a', { title: 'Mine now' }), 403);
  assert.equal(await statusOf('PUT', '/api/docs/items/i2', { kind: 'note' }), 403);
  await boss('PATCH', ask, { who: bossId, picked: at });
  assert.equal(await statusOf('PATCH', ask, { title: 'Too late' }), 403);
  assert.equal(await statusOf('DELETE', ask), 403);

  // A change of access counts at once.
  await boss('PATCH', `/api/people/${me.id}`, { access: { ...access, board: 2 } });
  assert.equal(await statusOf('PUT', '/api/docs/items/i2', { kind: 'note', text: 'Hello' }), 200);
  assert.equal((await rhea('GET', '/api/state')).body.docs.items.length, 2);
});

test('a board is seen and changed only by those it is shared with', async () => {
  await boss('PATCH', '/api/people/' + miraId, { off: false });
  mira = as((await nobody('POST', '/api/login', { email: 'mira@example.com', password: 'a fresh password' })).cookie);
  const status = async (who: Call, method: string, url: string, body?: unknown) => (await who(method, url, body)).status;
  const seen = async (who: Call) => {
    const { docs } = (await who('GET', '/api/state')).body;
    return [docs.boards, docs.items].map((l: { id: string }[]) => l.some((x) => x.id === 'plan' || x.id === 'plan-1'));
  };
  const note = { b: 'plan', kind: 'note', x: 0, y: 0, w: 200, h: 200, z: 1, text: 'Quiet launch' };
  await boss('PUT', '/api/docs/boards/plan', { name: 'Plan', open: 'none', at: new Date().toISOString() });
  await boss('PUT', '/api/docs/items/plan-1', note);
  assert.deepEqual(await seen(boss), [true, true]);
  // Mira is a user, and nobody shared it with her.
  assert.deepEqual(await seen(mira), [false, false]);
  assert.equal(await status(mira, 'PUT', '/api/docs/items/plan-2', note), 403);

  await boss('PATCH', '/api/docs/boards/plan', { people: { [miraId]: 'view' } });
  assert.deepEqual(await seen(mira), [true, true]);
  assert.equal(await status(mira, 'PATCH', '/api/docs/items/plan-1', { text: 'Loud launch' }), 403);
  assert.equal(await status(mira, 'PATCH', '/api/docs/boards/plan', { open: 'edit' }), 403);

  // Someone who may comment adds their own comments, and nothing else.
  await boss('PATCH', '/api/docs/boards/plan', { people: { [miraId]: 'comment' } });
  const talk = { ...note, kind: 'comment', w: 0, h: 0, text: 'Too quiet?' };
  await boss('PUT', '/api/docs/items/plan-3', talk);
  assert.equal(await status(mira, 'PUT', '/api/docs/items/plan-4', talk), 200);
  assert.equal(await status(mira, 'PUT', '/api/docs/items/plan-5', note), 403);
  assert.equal(await status(mira, 'PATCH', '/api/docs/items/plan-1', { text: 'Loud launch' }), 403);
  assert.equal(await status(mira, 'DELETE', '/api/docs/items/plan-3'), 403);
  assert.equal(await status(mira, 'DELETE', '/api/docs/items/plan-4'), 200);

  await boss('PATCH', '/api/docs/boards/plan', { people: { [miraId]: 'edit' } });
  assert.equal(await status(mira, 'PATCH', '/api/docs/items/plan-1', { text: 'Loud launch' }), 200);
  assert.equal(await status(mira, 'DELETE', '/api/docs/boards/plan'), 403);

  // Everything on a board goes with it.
  await boss('DELETE', '/api/docs/boards/plan');
  assert.equal(await basil.store.get('items', 'plan-1'), null);
});
test('comments are always in your own name', async () => {
  await mira('PUT', '/api/docs/comments/c1', { t: 'a', who: bossId, text: 'Looks right', health: 'good', at: new Date().toISOString() });
  const said = (await basil.store.get('comments', 'c1'))!;
  assert.equal(said.who, miraId);
  assert.equal(said.health, 'good');
  assert.equal((await mira('PATCH', '/api/docs/comments/c1', { text: 'Edited' })).status, 200);
});
test('a reaction is your own, and stays inside the conversation it belongs to', async () => {
  const like = { on: 'c1', e: 'love', who: bossId, at: new Date().toISOString() };
  assert.equal((await mira('PUT', '/api/docs/likes/c1-love-mira', like)).status, 200);
  assert.equal((await basil.store.get('likes', 'c1-love-mira'))!.who, miraId);
  assert.equal((await boss('DELETE', '/api/docs/likes/c1-love-mira')).status, 403);
  await mira('PUT', '/api/docs/likes/c2-odd-mira', { ...like, on: 'c2', e: 'odd' });
  assert.notEqual((await basil.store.get('likes', 'c2-odd-mira'))!.e, 'odd');
  await mira('PUT', '/api/docs/likes/l1-up-mira', { ...like, on: 'l1', e: 'up', people: [miraId, 'someone'] });
  const { docs } = (await boss('GET', '/api/state')).body;
  assert.deepEqual(
    docs.likes
      .map((l: { id: string }) => l.id)
      .filter((id: string) => id.endsWith('-mira'))
      .toSorted(),
    ['c1-love-mira', 'c2-odd-mira'],
  );
});
test('a conversation is read only by the people in it', async () => {
  const at = new Date().toISOString();
  const letter = { chat: 'talk', people: [bossId, miraId], text: 'Between us', at };
  assert.equal((await mira('PUT', '/api/docs/letters/l1', { ...letter, who: bossId })).status, 200);
  assert.equal((await basil.store.get('letters', 'l1'))!.who, miraId, 'nobody can write as someone else');
  const lettersFor = async (who: typeof mira) => (await who('GET', '/api/state')).body.docs.letters.length;
  assert.equal(await lettersFor(boss), 1);
  // Sent, it can be taken back by its writer, but not changed, and not removed by anyone else.
  assert.equal((await mira('PATCH', '/api/docs/letters/l1', { text: 'Something else' })).status, 403);
  assert.equal((await boss('DELETE', '/api/docs/letters/l1')).status, 403);
  assert.equal((await mira('PUT', '/api/docs/letters/l2', { ...letter, people: [bossId] })).status, 403, 'you are in what you write');
  // A super admin has no way in either.
  await mira('PUT', '/api/docs/letters/l3', { ...letter, chat: 'other', people: [miraId, 'someone'] });
  assert.equal(await lettersFor(boss), 1);
  assert.equal(await lettersFor(mira), 2);
  // What you have read is your own business.
  await mira('PUT', '/api/docs/marks/talk', { seen: at, star: true });
  assert.equal((await boss('GET', '/api/state')).body.docs.marks.length, 0);
  for (const id of ['l1', 'l3']) assert.equal((await mira('DELETE', `/api/docs/letters/${id}`)).status, 200);
});
test('the weather comes from MET Norway, asked once and with our name', async () => {
  assert.equal((await nobody('GET', '/api/weather?at=19.07,72.87')).status, 401);
  assert.equal((await boss('GET', '/api/weather?at=here')).status, 400);
  const w = (await boss('GET', '/api/weather?at=19.07,72.87')).body;
  assert.deepEqual([w.now, w.sky, w.day, w.wind], [21.4, 'rain', false, 18]);
  await boss('GET', '/api/weather?at=19.07,72.87');
  assert.equal(asked.length, 1);
  assert.match(asked[0]!['user-agent']!, /design@example\.com/);
});
test('Spotify: each person connects their own, and its key is kept encrypted', async () => {
  const c = as((await nobody('POST', '/api/login', { email: 'boss@example.com', password: 'correct horse' })).cookie);
  assert.equal((await c('GET', '/api/state')).body.server.spotify, 'off');
  assert.equal((await c('GET', '/api/spotify/now')).status, 401);
  assert.equal((await c('GET', '/api/spotify/back?code=ok&state=9999999999999.nope')).status, 400);
  const state = new URL(basil.music!.signIn(bossId)).searchParams.get('state')!;
  assert.equal((await c('GET', `/api/spotify/back?code=bad&state=${state}`)).status, 400);
  await c('GET', `/api/spotify/back?code=ok&state=${state}`);
  assert.equal((await c('GET', '/api/state')).body.server.spotify, 'on');
  assert.equal((await c('GET', '/api/spotify/now')).body.track.by, 'Arijit Singh');
  assert.equal((await c('POST', '/api/spotify/steer', { what: 'next' })).status, 200);
  assert.equal((await c('POST', '/api/spotify/steer', { what: '../albums' })).status, 400);
  assert.deepEqual(steered, ['GET /me/player/currently-playing', 'POST /me/player/next']);
  const [row] = await basil.db.query('SELECT token FROM spotify');
  assert(!row!.token.includes('keep-me-safe') && !Buffer.from(row!.token, 'base64').includes('keep-me-safe'));
});
test('home screen settings are kept, and nonsense is not', async () => {
  const c = as((await nobody('POST', '/api/login', { email: 'boss@example.com', password: 'correct horse' })).cookie);
  const pet = {
    kind: 'fox',
    name: 'Maple',
    full: 58,
    weight: 46,
    at: 'now',
    born: 'now',
    meals: [{ id: 'k1', what: 'Icons', size: 3, at: 'now' }],
  };
  await c('PUT', '/api/docs/prefs/pet', { pet });
  await c('PUT', '/api/docs/prefs/home', { widgets: [{ id: 'pet', size: 'l', x: 2, y: 0 }] });
  const { prefs } = (await c('GET', '/api/state')).body.docs;
  assert.deepEqual(prefs.find((p: { id: string }) => p.id === 'pet').pet, pet);
  assert.equal(prefs.find((p: { id: string }) => p.id === 'home').widgets[0].x, 2);
});
