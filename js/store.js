// Data layer. Shared things live in the artifact's database, your own tasks in your private corner of it.
// With no database (a local preview, or signed out) the sample data loads and nothing is kept.
export const S = { tickets: [], tags: [], goals: [], messages: [], tasks: [], people: [], prefs: {}, ready: false, live: false, me: 'Yash', canWrite: true, note: '' };
const subs = new Set();
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));
export const emit = () => subs.forEach((fn) => fn());

let db = null, uid = null, assets = null, sample = null;
export const caps = { get assets() { return assets; }, get sample() { return sample; } };
const COLL = ['tickets', 'tags', 'goals', 'messages'];
const pathOf = (c, id) => c === 'tasks' ? `data/users/${uid}/${id}` : `${c}/${id}`;
const queue = new Map();

export function newId(p = 'x') { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function push(path, op) {
  // One write at a time per document; only the newest waiting write is sent.
  const q = queue.get(path) || { busy: false, next: null };
  q.next = op; queue.set(path, q);
  if (q.busy) return;
  (async () => {
    q.busy = true;
    while (q.next) {
      const run = q.next; q.next = null;
      try { await run(); } catch (e) { S.note = e?.code === 'invalid_argument' ? 'You can look around, but only contributors can make changes.' : 'That change didn’t save. Check your connection and try again.'; emit(); }
    }
    q.busy = false;
  })();
}
export function put(c, doc) {
  const { id, ...data } = doc, list = S[c], i = list.findIndex((x) => x.id === id);
  S[c] = i < 0 ? [...list, doc] : list.map((x) => (x.id === id ? doc : x)); emit();
  if (db && (c !== 'tasks' || uid)) push(pathOf(c, id), () => db.doc(pathOf(c, id)).set(JSON.parse(JSON.stringify(data))));
}
export function patch(c, id, change) {
  const cur = S[c].find((x) => x.id === id); if (!cur) return;
  put(c, { ...cur, ...(typeof change === 'function' ? change(cur) : change) });
}
export function drop(c, id) {
  S[c] = S[c].filter((x) => x.id !== id); emit();
  if (db && (c !== 'tasks' || uid)) push(pathOf(c, id), () => db.doc(pathOf(c, id)).delete());
}
export function setConfig(key, value) {
  S[key] = value; emit();
  if (db) push('config/' + key, () => db.doc('config/' + key).set({ value: JSON.parse(JSON.stringify(value)) }));
}

export async function start() {
  const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  const use = (n) => (window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));
  use('assets').then((a) => { assets = a; emit(); }); use('sample').then((s) => { sample = s; emit(); });
  const dbSoon = use('db'), userSoon = use('user'), d = await wait(dbSoon, 12000);
  if (!d) {
    dbSoon.then((late) => { if (late) { Object.assign(S, { tickets: [], tags: [], goals: [], messages: [], tasks: [], ready: false, note: '' }); emit(); connect(late, userSoon); } });
    if (db) return;
    const r = await fetch('data/sample.json').then((x) => x.json()).catch(() => null);
    if (r) Object.assign(S, r);
    S.goals = S.goals.map((g) => ({ ...g, day: today() }));
    if (db) return;
    S.ready = true; S.note = window.claude?.use ? 'Showing sample data. Changes here won’t be saved.' : ''; emit(); return;
  }
  await connect(d, userSoon);
}
async function connect(d, userSoon) {
  const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  const user = await wait(userSoon, 12000);
  db = d; S.live = true;
  uid = user ? await user.id().catch(() => null) : null;
  if (user && uid) { const p = await user.profiles([uid]).catch(() => ({})); const n = p?.[uid]?.name; if (n) S.me = n.split(' ')[0]; }
  if (user && (await user.can('data.write').catch(() => null)) === false) S.canWrite = false;
  const seen = new Set(), need = COLL.length + 2 + (uid ? 1 : 0);
  const slow = setTimeout(() => { if (!S.ready) { S.note = 'Still trying to reach your data.'; emit(); } }, 10000);
  const got = (k) => { seen.add(k); if (!S.ready && seen.size >= need) { S.ready = true; S.note = ''; clearTimeout(slow); } emit(); };
  const fail = (k) => () => { S.note = 'Lost touch with your data. Reload to try again.'; got(k); };
  const rows = (snap) => snap.docs.map((x) => ({ ...x.data(), id: x.id }));
  const take = (k, path) => (snap) => {
    // Keep what someone is still saving here; the store catches up right after.
    const mine = new Map(S[k].filter((x) => { const q = queue.get(pathOf(k, x.id)); return q && (q.busy || q.next); }).map((x) => [x.id, x]));
    S[k] = rows(snap).map((x) => mine.get(x.id) || x); if (!snap.metadata.fromCache || !snap.empty) got(k); else emit();
  };
  COLL.forEach((c) => db.collection(c).onSnapshot(take(c), fail(c)));
  if (uid) db.collection('data/users/' + uid).onSnapshot(take('tasks'), fail('tasks'));
  ['people', 'prefs'].forEach((k) => db.doc('config/' + k).onSnapshot((s) => { if (s.exists) S[k] = s.data().value; got(k); }, fail(k)));
}

/* helpers shared by the screens */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const when = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase(); };
export const STAGES = [
  { id: 'brief', name: 'Brief', c: 0, tomato: 'Backlog' }, { id: 'explore', name: 'Exploring', c: 1, tomato: 'In design' }, { id: 'feedback', name: 'In feedback', c: 2, tomato: 'In review' },
  { id: 'refine', name: 'Refining', c: 3, tomato: 'In design' }, { id: 'done', name: 'Handed off', c: 4, tomato: 'Ready to build' } ];
export const stageOf = (id) => STAGES.find((s) => s.id === id) || STAGES[0];
export const safeImg = (u) => (typeof u === "string" && /^(img\/|\/_blob\/|blob:)[\w.:\-/]+$/.test(u) ? u : "");
export const safeLink = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '');
export const nextNo = () => 'DSN-' + (Math.max(0, ...S.tickets.map((t) => +String(t.no || '').replace(/\D/g, '') || 0)) + 1);
export function readTags(raw) {
  const ids = []; const title = raw.replace(/(^|\s)#([^\s#]+)/g, (_, a, n) => { ids.push(ensureTag(n)); return a; }).replace(/\s+/g, ' ').trim(); return { title, ids };
}
export function ensureTag(name) {
  const t = S.tags.find((x) => x.name.toLowerCase() === name.trim().toLowerCase()); if (t) return t.id;
  const id = newId('t'); put('tags', { id, name: name.trim(), c: [3, 7, 4, 5, 2, 6, 1][S.tags.length % 7] }); return id;
}
export function decisions() {
  const o = []; S.tickets.forEach((t) => (t.rounds || []).forEach((r, i) => { if (!r.dec) return; const to = r.pick != null ? t.rounds[r.pick] : t.rounds[i + 1] || r; o.push({ t, i, r, to }); })); return o;
}
// "[26/12/26, 7:41 PM] Mira: text" and "26/12/26, 19:41 - Mira: text" are how WhatsApp copies and exports chats.
export function parseChat(raw) {
  const out = []; const re = /^\u200e?\[?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?)\]?\s*(?:-\s*)?([^:]{1,40}):\s?(.*)$/i;
  raw.split(/\r?\n/).forEach((line) => { const m = line.match(re); if (m) out.push({ who: m[3].trim(), time: m[2].replace(/(\d[:.]\d\d)[:.]\d\d/, '$1').trim().toLowerCase(), text: m[4].trim() }); else if (line.trim()) { const l = out[out.length - 1]; if (l && l.time) l.text += '\n' + line.trim(); else out.push({ who: S.me, time: '', text: line.trim() }); } });
  return out.filter((m) => m.text && !/omitted$|end-to-end encrypted/i.test(m.text)).slice(-40);
}
