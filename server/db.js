// One SQLite file holds everything except pictures.
// Shared and private documents live in "docs"; private ones carry their owner's id and are only ever read back for that person.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const SHARED = ['tickets', 'rounds', 'feedback', 'tags', 'goals', 'messages', 'notes'];
export const MINE = ['tasks', 'mynotes'];

export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const MIGRATIONS = [`
  CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','user')), color TEXT NOT NULL, off INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
  CREATE TABLE sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
  CREATE TABLE links (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, user TEXT, expires INTEGER NOT NULL);
  CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, perms TEXT NOT NULL, at TEXT NOT NULL, used TEXT);
  CREATE TABLE docs (coll TEXT NOT NULL, owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (coll, owner, id));
  CREATE TABLE seen (key TEXT PRIMARY KEY);
  CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL);
`];

/* What each kind of document may hold. Anything else is dropped. */
const str = (max) => (v) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const id = (v) => (typeof v === 'string' && /^[\w.-]{0,120}$/.test(v) ? v : undefined);
const bool = (v) => (typeof v === 'boolean' ? v : undefined);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const maybe = (f) => (v) => (v === null ? null : f(v));
const list = (f, max) => (v) => (Array.isArray(v) ? v.slice(0, max).map(f).filter((x) => x !== undefined) : undefined);
const shape = (fields) => (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out = {};
  for (const [k, f] of Object.entries(fields)) if (v[k] !== undefined) { const x = f(v[k]); if (x !== undefined) out[k] = x; }
  return out;
};
const picture = (v) => (v === '' || (typeof v === 'string' && /^(\/files\/|img\/)[\w.-]+$/.test(v)) ? v : undefined);
const link = (v) => (v === '' || (typeof v === 'string' && /^https:\/\/[^\s]{1,2000}$/.test(v)) ? v : undefined);
const stage = (v) => (['brief', 'explore', 'feedback', 'refine', 'done'].includes(v) ? v : undefined);
const note = { title: str(300), at: str(40), up: str(40), by: str(120), owner: id, tk: id, blocks: list(shape({ k: id, t: (v) => (['p', 'h', 'li', 'todo', 'q', 'img'].includes(v) ? v : undefined), x: str(20000), done: bool, img: picture }), 2000) };
const SHAPES = {
  tickets: { no: str(20), title: str(300), brief: str(20000), stage, who: str(120), tags: list(id, 50), tom: str(60), tomState: str(80), phone: bool, open: list(shape({ text: str(500), done: bool }), 200), at: str(40), by: str(120) },
  rounds: { t: id, title: str(300), what: str(5000), word: str(60), img: picture, thumb: picture, wide: picture, w: maybe(num), h: maybe(num), low: bool, figma: link, dec: str(1000), why: str(5000), pick: id, status: str(20), said: maybe(shape({ who: str(120), at: str(40) })), at: str(40), by: str(120) },
  feedback: { t: id, r: id, who: str(120), src: str(40), text: str(10000), ok: maybe(bool), did: str(5000), at: str(40), x: num, y: num, re: id },
  tags: { name: str(60), c: num },
  goals: { who: str(120), text: str(500), done: bool, day: str(10) },
  messages: { who: str(120), src: str(40), time: str(40), text: str(10000), suggest: str(300), tags: list(id, 50), fb: id, order: num },
  notes: note, mynotes: note,
  tasks: { text: str(1000), tags: list(id, 50), done: bool, order: num },
};
export const cleanDoc = (coll, data) => shape(SHAPES[coll])(data);

export function openDb(dir) {
  if (dir !== ':memory:') fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dir === ':memory:' ? dir : path.join(dir, 'basil.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const at = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = at; v < MIGRATIONS.length; v++) db.exec(`BEGIN; ${MIGRATIONS[v]} PRAGMA user_version = ${v + 1}; COMMIT;`);
  const cache = new Map();
  const q = (sql) => { if (!cache.has(sql)) cache.set(sql, db.prepare(sql)); return cache.get(sql); };
  const listeners = new Set();
  const own = (coll, user) => (MINE.includes(coll) ? user : '');
  const tell = (coll, owner, docId, doc) => listeners.forEach((f) => f({ coll, owner, id: docId, doc }));

  const docs = {
    onChange: (f) => listeners.add(f),
    all: (coll, user = '') => q('SELECT id, data FROM docs WHERE coll = ? AND owner = ? ORDER BY rowid').all(coll, own(coll, user)).map((r) => ({ ...JSON.parse(r.data), id: r.id })),
    get(coll, docId, user = '') {
      const r = q('SELECT data FROM docs WHERE coll = ? AND owner = ? AND id = ?').get(coll, own(coll, user), docId);
      return r ? { ...JSON.parse(r.data), id: docId } : null;
    },
    save(coll, docId, data, user = '') {
      if (!/^[\w.-]{1,120}$/.test(docId)) throw new Problem(400, 'That id can’t be used.');
      const clean = cleanDoc(coll, data);
      if (!clean) throw new Problem(400, 'That can’t be saved.');
      q('INSERT INTO docs (coll, owner, id, data, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (coll, owner, id) DO UPDATE SET data = excluded.data, at = excluded.at').run(coll, own(coll, user), docId, JSON.stringify(clean), new Date().toISOString());
      const doc = { ...clean, id: docId };
      tell(coll, own(coll, user), docId, doc);
      return doc;
    },
    drop(coll, docId, user = '') {
      if (q('DELETE FROM docs WHERE coll = ? AND owner = ? AND id = ?').run(coll, own(coll, user), docId).changes) tell(coll, own(coll, user), docId, null);
    },
    // Gives a new ticket the next free number, even when two people make one at the same moment.
    ticketNo(want, docId) {
      const others = docs.all('tickets').filter((t) => t.id !== docId), taken = new Set(others.map((t) => t.no));
      if (/^DSN-\d{1,6}$/.test(want || '') && !taken.has(want)) return want;
      return 'DSN-' + (Math.max(0, ...others.map((t) => +String(t.no).replace(/\D/g, '') || 0)) + 1);
    },
  };
  // True the first time a key is given, false ever after.
  const firstTime = (key) => q('INSERT OR IGNORE INTO seen (key) VALUES (?)').run(key).changes === 1;
  return { q, docs, firstTime, close: () => db.close(), tx: (f) => { db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
