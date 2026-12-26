// Everything the screens read lives in S. Screens change it with put, patch and drop.
// Saving goes through one of three backends with the same shape:
//   api.js    the Basil server (accounts, live updates, Figma, WhatsApp, agents)
//   claude.js the Claude artifact version
//   sample.js the bundled example data, where nothing is kept
export const S = {
  tickets: [], rounds: [], feedback: [], tags: [], goals: [], messages: [], notes: [],  // shared
  tasks: [], mynotes: [],                                                               // only yours
  people: [], me: 'yash', admin: true, ready: false, note: '', kind: '', agents: {}, auth: null,
};
export const SHARED = ['tickets', 'rounds', 'feedback', 'tags', 'goals', 'messages', 'notes'];
export const MINE = ['tasks', 'mynotes'];

const subs = new Set();
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));
let waiting = false;
export const emit = () => {
  if (waiting) return;
  waiting = true;
  queueMicrotask(() => { waiting = false; subs.forEach((fn) => fn()); });
};

let backend = null;
export const be = () => backend || {};
export const setBackend = (b) => { backend = b; S.kind = b.kind; emit(); };

/* Writes: one at a time per document, so a slow save can never undo a newer one. */
const queues = new Map();
const FAIL = 'That change didn’t save. Check your connection and try again.';
function push(key, run) {
  const q = queues.get(key) || { busy: false, next: [] };
  queues.set(key, q);
  q.next.push(run);
  if (q.busy) return;
  q.busy = true;
  (async () => {
    while (q.next.length) {
      try { await q.next.shift()(); if (S.note === FAIL) { S.note = ''; emit(); } }
      catch (e) { S.note = e?.friendly || FAIL; emit(); }
    }
    q.busy = false;
  })();
}
const clean = (d) => JSON.parse(JSON.stringify(d));

export function put(coll, doc) {
  const { id, ...data } = doc;
  const had = S[coll].some((x) => x.id === id);
  S[coll] = had ? S[coll].map((x) => (x.id === id ? doc : x)) : [...S[coll], doc];
  emit();
  if (backend?.set) push(coll + '/' + id, () => backend.set(coll, id, clean(data)));
  return doc;
}
export function patch(coll, id, change) {
  const cur = S[coll].find((x) => x.id === id);
  if (!cur) return;
  const part = typeof change === 'function' ? change(cur) : change;
  S[coll] = S[coll].map((x) => (x.id === id ? { ...x, ...part } : x));
  emit();
  if (backend?.update) push(coll + '/' + id, () => backend.update(coll, id, clean(part)));
}
export function drop(coll, id) {
  S[coll] = S[coll].filter((x) => x.id !== id);
  emit();
  if (backend?.del) push(coll + '/' + id, () => backend.del(coll, id));
}
// What the backend sends in. Anything still being saved here keeps its local copy.
export function receive(coll, docs) {
  const mine = new Map(S[coll].filter((x) => busy(coll, x.id)).map((x) => [x.id, x]));
  S[coll] = [...docs.map((x) => mine.get(x.id) || x), ...[...mine.values()].filter((m) => !docs.some((x) => x.id === m.id))];
  emit();
}
export function receiveOne(coll, id, doc) {
  if (busy(coll, id)) return;
  S[coll] = doc ? (S[coll].some((x) => x.id === id) ? S[coll].map((x) => (x.id === id ? doc : x)) : [...S[coll], doc]) : S[coll].filter((x) => x.id !== id);
  emit();
}
const busy = (coll, id) => { const q = queues.get(coll + '/' + id); return !!q && (q.busy || q.next.length > 0); };

/* People. "who" is a person's id, or a plain name for someone outside Basil, such as a Figma commenter. */
const TINTS = ['#c9dbf2', '#f3d5c8', '#cfe5cf', '#e1d5f2', '#f1dfb4', '#c8e4e3', '#f0cfdb'];
export function person(who) {
  const p = S.people.find((x) => x.id === who || (x.uid && x.uid === who));
  const name = p?.name || (p ? 'Someone' : who) || 'Someone';
  const tint = /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : TINTS[[...String(who)].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  return { id: p?.id || who, name, first: name.split(' ')[0], tint, known: !!p };
}
export const myName = () => person(S.me).first;

/* Time */
export const now = () => new Date().toISOString();
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function when(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  const days = Math.round((new Date(today()) - new Date(today(d))) / 864e5);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  if (days === 0) return time;
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
}
// WhatsApp pastes keep the time as it was written; the server sends full dates.
export const stamp = (t) => (/^\d{4}-\d\d-\d\dT/.test(t || '') ? when(t) : t || '');
export const longDay = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/* Tickets, rounds and feedback */
export const STAGES = [
  { id: 'brief', name: 'Brief', tomato: 'Backlog' },
  { id: 'explore', name: 'Exploring', tomato: 'In design' },
  { id: 'feedback', name: 'In feedback', tomato: 'In review' },
  { id: 'refine', name: 'Refining', tomato: 'In design' },
  { id: 'done', name: 'Handed off', tomato: 'Ready to build' },
];
export const stageOf = (id) => STAGES.find((s) => s.id === id) || STAGES[0];
export const ticket = (id) => S.tickets.find((t) => t.id === id);
export const roundsOf = (id) => S.rounds.filter((r) => r.t === id).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
export const feedbackOf = (rid) => S.feedback.filter((f) => f.r === rid).sort((a, b) => (a.at < b.at ? -1 : 1));
export const cover = (t) => roundsOf(t.id).filter((r) => safeImg(r.img)).pop();
export function roundWord(r, last) {
  if (!last) return r.word || 'Changed';
  if (r.status === 'approved') return 'Approved';
  const n = feedbackOf(r.id).filter((f) => f.ok == null).length;
  if (n) return `${n} to decide`;
  if (r.status === 'changes') return 'Changes asked';
  return feedbackOf(r.id).length ? 'All decided' : 'No feedback yet';
}
export const nextNo = () => 'DSN-' + (Math.max(0, ...S.tickets.map((t) => +String(t.no || '').replace(/\D/g, '') || 0)) + 1);
export const newId = (p = 'x') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function makeTicket({ title, tags = [], who = S.me, stage = 'brief', brief = '', tom = '' }) {
  const no = nextNo();
  return put('tickets', { id: no.toLowerCase() + '-' + Math.random().toString(36).slice(2, 6), no, title, tags, who, stage, brief, tom, open: [], at: now(), by: S.me });
}
export function addRound(t, more = {}) {
  const n = roundsOf(t).length + 1;
  const r = put('rounds', { id: newId('r'), t, title: 'Round ' + n, what: '', img: '', at: now(), by: S.me, ...more });
  patch('tickets', t, { stage: 'feedback' });
  return r;
}
export function addFeedback(r, text, more = {}) {
  return put('feedback', { id: newId('f'), t: r.t, r: r.id, who: S.me, src: 'review', text, ok: null, did: '', at: now(), ...more });
}
export function removeTicket(t) {
  // Returns a way to bring everything back.
  const rs = S.rounds.filter((r) => r.t === t.id), fs = S.feedback.filter((f) => f.t === t.id);
  fs.forEach((f) => drop('feedback', f.id)); rs.forEach((r) => drop('rounds', r.id)); drop('tickets', t.id);
  return () => { put('tickets', t); rs.forEach((r) => put('rounds', r)); fs.forEach((f) => put('feedback', f)); };
}
export function decisions() {
  return S.rounds.filter((r) => r.dec && ticket(r.t)).map((r) => {
    const all = roundsOf(r.t), i = all.findIndex((x) => x.id === r.id);
    return { r, t: ticket(r.t), n: i + 1, to: all.find((x) => x.id === r.pick) || all[i + 1] || null };
  }).sort((a, b) => (a.r.at < b.r.at ? 1 : -1));
}

/* Tags and tasks */
export function ensureTag(name) {
  const t = S.tags.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  if (t) return t.id;
  return put('tags', { id: newId('t'), name: name.trim(), c: [3, 7, 4, 5, 2, 6, 1][S.tags.length % 7] }).id;
}
export function readTags(raw) {
  const ids = [];
  const title = raw.replace(/(^|\s)#([^\s#]+)/g, (_, a, n) => { ids.push(ensureTag(n)); return a; }).replace(/\s+/g, ' ').trim();
  return { title, ids };
}
export function addTask(raw, more) {
  const { title, ids } = readTags(raw);
  if (title) return put('tasks', { id: newId('k'), text: title, tags: ids, done: false, order: Date.now(), ...more });
}

/* Only ever show pictures and links that are safe to show. */
export const safeImg = (u) => (typeof u === 'string' && /^(img\/|\/_blob\/|\/files\/|blob:)[\w.:\-/]+$/.test(u) ? u : '');
export const safeLink = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '');
export function figmaRef(url) {
  const m = String(url || '').match(/^https:\/\/(?:www\.)?figma\.com\/(?:design|file)\/([0-9a-zA-Z]{10,128})(?:\/branch\/([0-9a-zA-Z]{10,128}))?/);
  const node = String(url || '').match(/[?&]node-id=(\d+)(?:-|:|%3A)(\d+)/i);
  return m && node ? { key: m[2] || m[1], node: `${node[1]}:${node[2]}` } : null;
}

// "[26/12/26, 7:41 PM] Mira: text" and "26/12/26, 19:41 - Mira: text" are how WhatsApp copies and exports chats.
export function parseChat(raw) {
  const line = /^\u200e?\[?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?)\]?\s*(?:-\s*)?([^:]{1,40}):\s?(.*)$/i;
  const out = [];
  raw.split(/\r?\n/).forEach((l) => {
    const m = l.match(line), prev = out[out.length - 1];
    if (m) out.push({ who: m[3].trim(), time: m[2].replace(/(\d[:.]\d\d)[:.]\d\d/, '$1').trim().toLowerCase(), text: m[4].trim() });
    else if (l.trim() && prev?.time) prev.text += '\n' + l.trim();
    else if (l.trim()) out.push({ who: S.me, time: '', text: l.trim() });
  });
  return out.filter((m) => m.text && !/omitted$|end-to-end encrypted/i.test(m.text)).slice(-40);
}

// Saves what a Figma frame shows right now, with its comments, as feedback on a round. Running it again only adds what is new.
export async function captureFigma(r, { picture = true, comments = true } = {}) {
  const ref = figmaRef(r.figma);
  if (!ref) throw new Error('That isn’t a link to a Figma frame. In Figma, select the frame and copy its link.');
  const got = await backend.figma(ref, { picture, comments, round: r.id });
  if (got.img) patch('rounds', r.id, { img: got.img, w: got.w, h: got.h, wide: '' });
  let added = 0;
  (got.comments || []).forEach((c) => {
    const id = 'fig-' + r.id + '-' + c.id, old = S.feedback.find((f) => f.id === id);
    // The same comment stays with the round it was first made on.
    if (!old && S.feedback.some((f) => f.t === r.t && f.src === 'Figma' && f.id.endsWith('-' + c.id))) return;
    if (!old) { put('feedback', { id, t: r.t, r: r.id, who: c.who, src: 'Figma', text: c.text, at: c.at, ok: null, did: '', ...(c.x != null && { x: c.x, y: c.y }), ...(c.re && { re: 'fig-' + r.id + '-' + c.re }) }); if (!c.re) added++; }
    else if (old.text !== c.text) patch('feedback', id, { text: c.text });
  });
  return { added, img: !!got.img };
}
