// Accounts, sessions, invites and roles. Passwords are kept as scrypt hashes; session, invite and agent tokens only as SHA-256 hashes.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { Problem } from './db.js';

const scrypt = promisify(crypto.scrypt);
const DAY = 864e5, COLORS = ['#c9dbf2', '#f3d5c8', '#cfe5cf', '#e1d5f2', '#f1dfb4', '#c8e4e3', '#f0cfdb'];
export const newToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
async function hashPassword(pw) { const salt = crypto.randomBytes(16); return `${salt.toString('hex')}:${(await scrypt(pw, salt, 32, COST)).toString('hex')}`; }
async function checkPassword(pw, stored) { const [salt, hash] = stored.split(':'); return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), await scrypt(pw, Buffer.from(salt, 'hex'), 32, COST)); }

export function accounts(db) {
  const { q } = db, tries = new Map();
  const goodName = (v) => { const n = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80); if (!n) throw new Problem(400, 'Add your name.'); return n; };
  const goodEmail = (v) => { const e = String(v || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw new Problem(400, 'That email address doesn’t look right.'); return e; };
  const goodPassword = (v) => { if (typeof v !== 'string' || v.length < 10 || v.length > 200) throw new Problem(400, 'Use a password with 10 characters or more.'); return v; };
  const view = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, color: u.color, off: !!u.off });
  const user = (id) => q('SELECT * FROM users WHERE id = ?').get(String(id || ''));
  const count = () => q('SELECT count(*) n FROM users').get().n;
  const useLink = (kind, token) => {
    const l = q('SELECT * FROM links WHERE hash = ? AND kind = ? AND expires > ?').get(hashToken(token || ''), kind, Date.now());
    if (!l) throw new Problem(400, 'This link has expired or was already used. Ask a super admin for a new one.');
    return l;
  };
  const makeLink = (kind, who, days) => { const token = newToken(); q('DELETE FROM links WHERE expires < ?').run(Date.now()); q('INSERT INTO links (hash, kind, user, expires) VALUES (?, ?, ?, ?)').run(hashToken(token), kind, who, Date.now() + days * DAY); return token; };
  const create = (name, email, password, role) => {
    if (q('SELECT 1 FROM users WHERE email = ?').get(email)) throw new Problem(400, 'There’s already an account with that email. Sign in instead.');
    const id = 'u_' + crypto.randomBytes(8).toString('hex');
    q('INSERT INTO users (id, name, email, password, role, color, at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, name, email, password, role, COLORS[count() % COLORS.length], new Date().toISOString());
    return user(id);
  };
  // Ten wrong tries in fifteen minutes, then a pause.
  const guard = (key) => { const t = Date.now(), l = (tries.get(key) || []).filter((x) => t - x < 9e5); if (l.length >= 10) throw new Problem(429, 'Too many tries. Wait fifteen minutes, then try again.'); l.push(t); tries.set(key, l); if (tries.size > 5000) tries.delete(tries.keys().next().value); };

  return {
    count, user, view,
    people: () => q('SELECT * FROM users ORDER BY at').all().map(view),
    startSession(id) { const token = newToken(); q('DELETE FROM sessions WHERE expires < ?').run(Date.now()); q('INSERT INTO sessions (hash, user, expires) VALUES (?, ?, ?)').run(hashToken(token), id, Date.now() + 30 * DAY); return token; },
    session(token) { const s = token && q('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.expires > ? AND u.off = 0').get(hashToken(token), Date.now()); return s || null; },
    endSession: (token) => q('DELETE FROM sessions WHERE hash = ?').run(hashToken(token)),
    async setup(b) {
      const name = goodName(b.name), email = goodEmail(b.email), hash = await hashPassword(goodPassword(b.password));
      if (count()) throw new Problem(403, 'Basil already has a super admin. Ask them for an invite.');
      return create(name, email, hash, 'admin');
    },
    async join(b) {
      useLink('invite', b.token);
      const name = goodName(b.name), email = goodEmail(b.email), hash = await hashPassword(goodPassword(b.password));
      return db.tx(() => { const l = useLink('invite', b.token), u = create(name, email, hash, 'user'); q('DELETE FROM links WHERE hash = ?').run(l.hash); return u; });
    },
    async login(b, ip) {
      const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
      guard('e:' + email); guard('i:' + ip + ':' + email);
      const u = q('SELECT * FROM users WHERE email = ?').get(email);
      const ok = await checkPassword(String(b.password || '').slice(0, 200), u?.password || `${'00'.repeat(16)}:${'00'.repeat(32)}`);
      if (!u || !ok) throw new Problem(401, 'That email and password don’t match.');
      if (u.off) throw new Problem(403, 'This account has no access. Ask a super admin.');
      tries.delete('e:' + email); tries.delete('i:' + ip + ':' + email);
      return u;
    },
    invite: () => makeLink('invite', null, 7),
    resetLink: (id) => { if (!user(id)) throw new Problem(404, 'That person isn’t here any more.'); return makeLink('reset', id, 1); },
    async reset(b) {
      useLink('reset', b.token); const hash = await hashPassword(goodPassword(b.password));
      return db.tx(() => { const l = useLink('reset', b.token); q('DELETE FROM links WHERE hash = ?').run(l.hash); q('UPDATE users SET password = ? WHERE id = ?').run(hash, l.user); q('DELETE FROM sessions WHERE user = ?').run(l.user); return user(l.user); });
    },
    async changePassword(u, b) {
      guard('p:' + u.id);
      if (!(await checkPassword(String(b.old || ''), u.password))) throw new Problem(400, 'Your current password isn’t right.');
      const hash = await hashPassword(goodPassword(b.next)); q('UPDATE users SET password = ? WHERE id = ?').run(hash, u.id); q('DELETE FROM sessions WHERE user = ?').run(u.id); tries.delete('p:' + u.id);
    },
    rename: (u, name) => q('UPDATE users SET name = ? WHERE id = ?').run(goodName(name), u.id),
    setPerson(id, c) {
      const u = user(id); if (!u) throw new Problem(404, 'That person isn’t here any more.');
      const role = c.role === 'admin' || c.role === 'user' ? c.role : u.role, off = typeof c.off === 'boolean' ? +c.off : u.off;
      const others = q("SELECT count(*) n FROM users WHERE role = 'admin' AND off = 0 AND id <> ?").get(id).n;
      if (!others && u.role === 'admin' && !u.off && (role !== 'admin' || off)) throw new Problem(400, 'Basil needs at least one super admin.');
      q('UPDATE users SET role = ?, off = ? WHERE id = ?').run(role, off, id);
      if (off) q('DELETE FROM sessions WHERE user = ?').run(id);
    },
  };
}
