// The web server: the app's files, its API, live updates and the outside connections.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb, Problem, SHARED, MINE } from './db.js';
import { accounts, newToken, hashToken } from './accounts.js';
import { figma } from './figma.js';
import { whatsapp, tomato, signed, same } from './hooks.js';
import { mcp, PERMS } from './mcp.js';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '../web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif' };
const MB = 1024 * 1024;

export function createApp(cfg) {
  const db = openDb(cfg.dataDir), { q, docs } = db, acc = accounts(db);
  const files = cfg.dataDir === ':memory:' ? fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'basil-')) : path.join(cfg.dataDir, 'files');
  fs.mkdirSync(files, { recursive: true });

  /* Pictures: the type is read from the bytes, never taken from the sender. */
  const kind = (b) => (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? '.png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? '.jpg' : b.toString('latin1', 0, 4) === 'GIF8' ? '.gif' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? '.webp' : '');
  const savePicture = (b) => {
    const ext = kind(b); if (!ext) throw new Problem(400, 'Use a PNG, JPG, WebP or GIF picture.');
    const name = crypto.randomBytes(16).toString('hex') + ext; fs.writeFileSync(path.join(files, name), b, { flag: 'wx' }); return '/files/' + name;
  };
  const fig = figma(cfg, db, savePicture), tom = tomato(cfg, db, (who) => acc.user(who)?.name || who || ''), agentCall = mcp(db, acc.people);

  /* Live updates */
  const streams = new Set();
  const send = (s, event, data) => s.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  docs.onChange(({ coll, owner, id, doc }) => streams.forEach((s) => (!owner || owner === s.user) && send(s, 'doc', { coll, id, doc })));
  const reload = () => streams.forEach((s) => send(s, 'reload', {}));
  const cut = (user) => streams.forEach((s) => { if (s.user === user) { streams.delete(s); s.res.end(); } });

  const readBody = (req, max) => new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { no(new Problem(413, 'That’s too big.')); req.resume(); req.removeAllListeners('data'); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no);
  });
  const readJson = async (req, max = MB) => { const b = await readBody(req, max); try { const v = b.length ? JSON.parse(b) : {}; if (v && typeof v === 'object') return v; } catch { /* below */ } throw new Problem(400, 'That couldn’t be read.'); };
  const cookie = (req) => /(?:^|;\s*)basil=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const secure = cfg.publicUrl.startsWith('https:');
  const setCookie = (res, token) => res.setHeader('set-cookie', `basil=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? 30 * 86400 : 0}${secure ? '; Secure' : ''}`);
  const json = (res, status, data) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
  const ip = (req) => (cfg.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
  const sameSite = (req) => { const o = req.headers.origin; if (!o) return req.headers['sec-fetch-site'] !== 'cross-site'; if (cfg.publicUrl) return o === new URL(cfg.publicUrl).origin; try { return new URL(o).host === req.headers.host; } catch { return false; } };
  const admin = (me) => { if (me.role !== 'admin') throw new Problem(403, 'Only a super admin can do that.'); };
  const enter = (res, u) => { setCookie(res, acc.startSession(u.id)); json(res, 200, { ok: true }); };
  const agentView = (a) => ({ id: a.id, name: a.name, perms: JSON.parse(a.perms), at: a.at, used: a.used });
  const goodPerms = (v) => PERMS.filter((p) => Array.isArray(v) && v.includes(p));

  function writeDoc(me, coll, id, data, part) {
    const old = docs.get(coll, id, me.id);
    if (part && !old) throw new Problem(404, 'That was deleted by someone else.');
    const d = part ? { ...old, ...data } : { ...data };
    if (coll === 'tickets' && (!old || d.no !== old.no)) d.no = old ? old.no : docs.ticketNo(d.no, id);
    if (coll === 'notes') { d.owner = old ? old.owner : me.id; d.by = me.id; }
    if (coll === 'mynotes') { d.owner = me.id; d.by = me.id; }
    if (coll === 'feedback') { if (old) { d.who = old.who; d.src = old.src; } else if (d.src === 'review') d.who = me.id; }
    return docs.save(coll, id, d, me.id);
  }

  async function api(req, res, url) {
    const p = url.pathname.split('/').slice(2).map(decodeURIComponent), m = req.method, at = `${m} ${p[0]}`;
    if (m !== 'GET' && !sameSite(req)) throw new Problem(403, 'That request came from another site.');
    const token = cookie(req), me = acc.session(token);
    if (at === 'GET session') return json(res, 200, { basil: true, first: !acc.count(), user: me ? acc.view(me) : null });
    if (at === 'POST setup') return enter(res, await acc.setup(await readJson(req)));
    if (at === 'POST join') { const u = await acc.join(await readJson(req)); reload(); return enter(res, u); }
    if (at === 'POST login') return enter(res, await acc.login(await readJson(req), ip(req)));
    if (at === 'POST reset') { const u = await acc.reset(await readJson(req)); cut(u.id); return enter(res, u); }
    if (!me) throw new Problem(401, 'Sign in again to continue.');
    if (at === 'POST logout') { acc.endSession(token); setCookie(res, ''); return json(res, 200, { ok: true }); }

    if (at === 'GET state') {
      const out = {}; for (const c of [...SHARED, ...MINE]) out[c] = docs.all(c, me.id);
      return json(res, 200, { me: acc.view(me), people: acc.people().map((x) => (me.role === 'admin' ? x : { ...x, email: undefined })), docs: out, server: { figma: !!fig, whatsapp: !!cfg.whatsappSecret, tomato: tom.on } });
    }
    if (at === 'GET events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' }); res.write(': hello\n\n');
      const s = { res, user: me.id }; streams.add(s); res.on('close', () => streams.delete(s)); res.on('error', () => streams.delete(s)); return;
    }
    if (p[0] === 'docs' && p.length === 3) {
      const [, coll, id] = p; if (![...SHARED, ...MINE].includes(coll)) throw new Problem(404, 'There’s nothing here.');
      if (m === 'PUT' || m === 'PATCH') return json(res, 200, { doc: writeDoc(me, coll, id, await readJson(req), m === 'PATCH') });
      if (m === 'DELETE') { const old = docs.get(coll, id, me.id); if (coll === 'notes' && old && old.owner !== me.id && me.role !== 'admin') throw new Problem(403, 'Only the person who wrote this note, or a super admin, can remove it.'); docs.drop(coll, id, me.id); return json(res, 200, { ok: true }); }
    }
    if (at === 'POST files') return json(res, 200, { url: savePicture(await readBody(req, 20 * MB)) });
    if (at === 'POST figma' && p[1] === 'capture') { if (!fig) throw new Problem(400, 'Figma isn’t connected yet. Ask a super admin.'); const b = await readJson(req); return json(res, 200, await fig.capture({ key: b.key, node: b.node, picture: b.picture !== false, comments: b.comments !== false })); }
    if (at === 'PATCH me') { acc.rename(me, (await readJson(req)).name); reload(); return json(res, 200, { ok: true }); }
    if (at === 'POST me' && p[1] === 'password') { await acc.changePassword(me, await readJson(req)); cut(me.id); return enter(res, me); }

    if (['invites', 'people', 'agents'].includes(p[0])) admin(me);
    if (at === 'POST invites') return json(res, 200, { token: acc.invite() });
    if (at === 'POST people' && p[2] === 'reset') return json(res, 200, { token: acc.resetLink(p[1]) });
    if (at === 'PATCH people' && p[1]) { const b = await readJson(req); acc.setPerson(p[1], b); if (b.off) cut(p[1]); reload(); return json(res, 200, { ok: true }); }
    if (at === 'GET agents') return json(res, 200, { agents: q('SELECT * FROM agents ORDER BY at').all().map(agentView) });
    if (at === 'POST agents') { const b = await readJson(req), name = String(b.name || '').trim().slice(0, 60); if (!name) throw new Problem(400, 'Name the agent.'); const t = newToken(); q('INSERT INTO agents (id, name, hash, perms, at) VALUES (?, ?, ?, ?, ?)').run('a_' + crypto.randomBytes(6).toString('hex'), name, hashToken(t), JSON.stringify(goodPerms(b.perms)), new Date().toISOString()); return json(res, 200, { token: t }); }
    if (at === 'PATCH agents' && p[1]) { q('UPDATE agents SET perms = ? WHERE id = ?').run(JSON.stringify(goodPerms((await readJson(req)).perms)), p[1]); return json(res, 200, { ok: true }); }
    if (at === 'DELETE agents' && p[1]) { q('DELETE FROM agents WHERE id = ?').run(p[1]); return json(res, 200, { ok: true }); }
    throw new Problem(404, 'There’s nothing here.');
  }

  async function hooks(req, res, url) {
    const which = url.pathname.slice(7);
    if (which === 'whatsapp' && req.method === 'GET') {
      if (!cfg.whatsappVerify || !same(url.searchParams.get('hub.verify_token') || '', cfg.whatsappVerify)) throw new Problem(403, 'Wrong verify token.');
      res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(String(url.searchParams.get('hub.challenge') || '').replace(/[^\w-]/g, ''));
    }
    if (req.method !== 'POST') throw new Problem(405, 'Use POST.');
    const raw = await readBody(req, MB); let b; try { b = JSON.parse(raw); } catch { throw new Problem(400, 'Send JSON.'); }
    if (which === 'whatsapp') { if (!signed(cfg.whatsappSecret, raw, req.headers['x-hub-signature-256'])) throw new Problem(401, 'Wrong signature.'); whatsapp(cfg, db, b); return json(res, 200, { ok: true }); }
    if (which === 'tomato') { if (!signed(cfg.tomatoSecret, raw, req.headers['x-basil-signature'])) throw new Problem(401, 'Wrong signature.'); if (!tom.receive(b)) throw new Problem(404, 'No ticket matches.'); return json(res, 200, { ok: true }); }
    if (which === 'figma') { if (!cfg.figmaPasscode || !same(b.passcode || '', cfg.figmaPasscode)) throw new Problem(401, 'Wrong passcode.'); json(res, 200, { ok: true }); if (fig && b.event_type === 'FILE_COMMENT' && fig.files().includes(b.file_key)) fig.sync(b.file_key).catch((e) => log('figma', e.message)); return; }
    throw new Problem(404, 'There’s nothing here.');
  }
  async function agents(req, res, url) {
    const given = url.pathname.split('/')[2] || /^Bearer (.+)$/i.exec(req.headers.authorization || '')?.[1];
    const a = given && q('SELECT * FROM agents WHERE hash = ?').get(hashToken(given));
    if (!a) { res.writeHead(401, { 'content-type': 'application/json' }); return res.end('{"error":"Unknown agent."}'); }
    if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); return res.end(); }
    if (!a.used || Date.now() - Date.parse(a.used) > 6e4) q('UPDATE agents SET used = ? WHERE id = ?').run(new Date().toISOString(), a.id);
    const b = await readJson(req), who = { name: a.name, perms: JSON.parse(a.perms) };
    const out = Array.isArray(b) ? b.slice(0, 50).map((x) => agentCall(who, x)).filter(Boolean) : agentCall(who, b);
    if (!out || (Array.isArray(out) && !out.length)) { res.writeHead(202); return res.end(); }
    json(res, 200, out);
  }
  function page(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Problem(405, 'Use GET.');
    const up = url.pathname.startsWith('/files/'), name = decodeURIComponent(up ? url.pathname.slice(7) : url.pathname === '/' ? '/index.html' : url.pathname);
    if (up && !acc.session(cookie(req))) throw new Problem(401, 'Sign in to see this.');
    if (up && !/^[0-9a-f]{32}\.(png|jpg|webp|gif)$/.test(name)) throw new Problem(404, 'There’s nothing here.');
    const base = up ? files : WEB, f = path.join(base, name), type = TYPES[path.extname(f)];
    if (!f.startsWith(base + path.sep) || !type) throw new Problem(404, 'There’s nothing here.');
    fs.stat(f, (e, s) => {
      if (e || !s.isFile()) return json(res, 404, { error: 'There’s nothing here.' });
      const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`;
      res.setHeader('etag', tag); res.setHeader('cache-control', up ? 'private, max-age=31536000, immutable' : 'no-cache');
      if (req.headers['if-none-match'] === tag) { res.writeHead(304); return res.end(); }
      res.writeHead(200, { 'content-type': type, 'content-length': s.size });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
    });
  }

  // Agent addresses hold a secret, so paths are never logged.
  const log = (what, text) => cfg.quiet || console.log(new Date().toISOString(), what, text);
  const server = http.createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'same-origin');
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if (secure) res.setHeader('strict-transport-security', 'max-age=31536000');
    try {
      const url = new URL(req.url, 'http://basil');
      if (url.pathname === '/health') return json(res, 200, { ok: true });
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (url.pathname.startsWith('/hooks/')) return await hooks(req, res, url);
      if (/^\/mcp(\/|$)/.test(url.pathname)) return await agents(req, res, url);
      page(req, res, url);
    } catch (e) {
      const known = e instanceof Problem || e instanceof URIError || e.code === 'ERR_INVALID_URL';
      if (!known) log('error', e.stack);
      if (res.headersSent) return res.destroy();
      json(res, e.status || (known ? 400 : 500), { error: known && e.status ? e.message : 'Something went wrong. Try again.' });
    }
  });

  const beat = setInterval(() => streams.forEach((s) => { s.res.write(': still here\n\n'); }), 25000);
  const post = setInterval(() => tom.flush().catch((e) => log('tomato', e.message)), 5000);
  const check = async () => { if (fig) for (const k of fig.files()) await fig.sync(k).catch((e) => log('figma', e.message)); };
  const poll = setInterval(check, cfg.figmaMinutes * 60000);
  [beat, post, poll].forEach((t) => t.unref());
  return { server, db, acc, fig, tom, close: () => new Promise((r) => { [beat, post, poll].forEach(clearInterval); streams.forEach((s) => s.res.end()); server.close(() => { db.close(); r(); }); server.closeAllConnections(); }) };
}
