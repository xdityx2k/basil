// Tickets, rounds, notes and the rest: small JSON documents, checked on the way in.
// Private ones carry their owner's id and are only ever read back for that person.
import {
  BRUSHES,
  HEALTH,
  ITEM_KINDS,
  PETS,
  REACTION_IDS,
  ROUTES,
  SHAPES as SHAPE_IDS,
  STAGES,
  TEAMS,
  WALLS,
  isMine,
  type Coll,
  type Docs,
} from '../shared/model.ts';
import { Problem, type Db, type Sql } from './db.ts';

/* What each kind of document may hold. Anything else is dropped. */
type Check = (v: unknown) => unknown;
const str =
  (max: number): Check =>
  (v) =>
    typeof v === 'string' ? v.replaceAll('\0', '').slice(0, max) : undefined;
const matches =
  (re: RegExp): Check =>
  (v) =>
    v === '' || (typeof v === 'string' && re.test(v)) ? v : undefined;
const one =
  (...options: string[]): Check =>
  (v) =>
    options.includes(v as string) ? v : undefined;
const id = matches(/^[\w.-]{1,120}$/);
const bool: Check = (v) => (typeof v === 'boolean' ? v : undefined);
const num: Check = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const maybe =
  (f: Check): Check =>
  (v) =>
    v === null ? null : f(v);
const list =
  (f: Check, max: number): Check =>
  (v) =>
    Array.isArray(v)
      ? v
          .slice(0, max)
          .map(f)
          .filter((x) => x !== undefined)
      : undefined;
const shape =
  (fields: Record<string, Check>): Check =>
  (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const out: Record<string, unknown> = {};
    for (const [key, check] of Object.entries(fields)) {
      const value = check((v as Record<string, unknown>)[key]);
      if (value !== undefined) out[key] = value;
    }
    return out;
  };
/** Values under names that aren't known ahead, such as people's ids. */
const named =
  (f: Check): Check =>
  (v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([k]) => /^[\w.-]{1,120}$/.test(k) && k !== '__proto__')
            .slice(0, 500)
            .map(([k, x]) => [k, f(x)])
            .filter(([, x]) => x !== undefined),
        )
      : undefined;
/** Anything odd closes the board to the team, never opens it. */
const access: Check = (v) => one('none', 'view', 'comment', 'edit')(v) ?? 'none';
const picture = matches(/^(\/files\/|img\/)[\w.-]+$/);
/** Never missing, because who may read a conversation follows from it. */
const people: Check = (v) => list(str(120), 100)(v) ?? [];
const link = matches(/^https:\/\/[^\s]{1,2000}$/);
const block = { k: id, t: one('p', 'h', 'li', 'todo', 'q', 'img'), x: str(20000), done: bool, img: picture };
const day = matches(/^\d{4}-\d\d-\d\d$/);
const note = {
  b: id,
  title: str(300),
  at: str(40),
  up: str(40),
  by: str(120),
  owner: id,
  tk: id,
  blocks: list(shape(block), 2000),
  x: num,
  y: num,
};
const end = shape({ i: id, x: num, y: num });
const item = {
  b: id,
  kind: one(...ITEM_KINDS),
  x: num,
  y: num,
  w: num,
  h: num,
  z: num,
  c: num,
  text: str(5000),
  pts: str(60000),
  sticker: str(40),
  shape: one(...SHAPE_IDS),
  from: end,
  to: end,
  route: one(...ROUTES),
  tips: num,
  dash: bool,
  turn: num,
  g: id,
  lock: bool,
  fs: num,
  mark: matches(/^[biu]{1,3}$/),
  align: one('left', 'center', 'right'),
  brush: one(...BRUSHES),
  thick: num,
  t: id,
  re: id,
  done: bool,
  img: picture,
  by: str(120),
  at: str(40),
};
const size: Check = (v) => (v === 1 || v === 2 || v === 3 ? v : undefined);
const pet = shape({
  kind: one(...PETS),
  name: str(40),
  full: num,
  weight: num,
  at: str(40),
  born: str(40),
  meals: list(shape({ id, what: str(300), size, at: str(40) }), 60),
  home: bool,
});
const stage = one(...STAGES.map((s) => s.id));

const SHAPES: { [C in Coll]: Record<Exclude<keyof Docs[C], 'id'>, Check> } = {
  tickets: {
    no: str(20),
    title: str(300),
    brief: str(20000),
    stage,
    who: str(120),
    picked: maybe(str(40)),
    log: list(shape({ s: stage, at: str(40) }), 60),
    from: one(...TEAMS.map((t) => t.id)),
    due: day,
    tags: list(id, 50),
    project: id,
    sprint: id,
    tom: str(60),
    tomState: str(80),
    phone: bool,
    open: list(shape({ text: str(500), done: bool }), 200),
    at: str(40),
    by: str(120),
    size,
  },
  rounds: {
    t: id,
    title: str(300),
    what: str(5000),
    word: str(60),
    img: picture,
    thumb: picture,
    wide: picture,
    w: maybe(num),
    h: maybe(num),
    low: bool,
    figma: link,
    dec: str(1000),
    why: str(5000),
    pick: id,
    status: str(20),
    said: maybe(shape({ who: str(120), at: str(40) })),
    at: str(40),
    by: str(120),
  },
  feedback: {
    t: id,
    r: id,
    who: str(120),
    src: str(40),
    text: str(10000),
    ok: maybe(bool),
    did: str(5000),
    at: str(40),
    x: num,
    y: num,
    re: id,
  },
  tags: { name: str(60), c: num },
  projects: { name: str(120), about: str(5000), c: num, team: list(str(120), 100), due: day, done: bool, at: str(40), by: str(120) },
  sprints: { name: str(120), goal: str(500), from: day, to: day, project: id },
  comments: { t: id, who: str(120), text: str(10000), health: one(...HEALTH.map((h) => h.id)), at: str(40), re: id, r: id },
  likes: { on: id, who: str(120), e: one(...REACTION_IDS), people: list(str(120), 100) },
  boards: { name: str(120), open: access, people: named(one('view', 'comment', 'edit')), project: id, at: str(40), by: str(120) },
  goals: { who: str(120), text: str(500), done: bool, day: str(10) },
  messages: {
    who: str(120),
    src: str(40),
    time: str(40),
    text: str(10000),
    suggest: str(300),
    tags: list(id, 50),
    fb: id,
    order: num,
    at: str(40),
    made: id,
  },
  letters: {
    chat: id,
    who: str(120),
    people,
    subject: str(200),
    text: str(10000),
    link: matches(/^[\w./~-]{1,250}$/),
    at: str(40),
  },
  notes: note,
  mynotes: note,
  items: item,
  myitems: item,
  tasks: { text: str(1000), tags: list(id, 50), done: bool, order: num, size, t: id },
  marks: { seen: str(40), done: str(40), star: bool },
  prefs: {
    order: list(id, 30),
    layout: one('dock', 'sidebar'),
    theme: one('auto', 'light', 'dark'),
    wall: one(...WALLS.map((w) => w.id)),
    tickets: one('list', 'board', 'calendar'),
    slim: bool,
    shut: list(id, 200),
    widths: named(num),
    pet,
    best: num,
    place: str(120),
    key: str(80),
  },
};

export interface Change {
  coll: Coll;
  owner: string;
  id: string;
  doc: Docs[Coll] | null;
  old: Docs[Coll] | null;
}
type New<C extends Coll> = Omit<Docs[C], 'id'>;

export interface Reader {
  all<C extends Coll>(coll: C, user?: string): Promise<Docs[C][]>;
  get<C extends Coll>(coll: C, id: string, user?: string): Promise<Docs[C] | null>;
}
export interface Writer extends Reader {
  sql: Sql;
  save<C extends Coll>(coll: C, id: string, data: New<C>, user?: string): Promise<Docs[C]>;
  drop(coll: Coll, id: string, user?: string): Promise<void>;
  /** True the first time a key is given, false ever after. */
  firstTime(key: string): Promise<boolean>;
  /** The next free ticket number, or the wanted one if nobody has it. */
  ticketNo(want: string | undefined, id: string): Promise<string>;
}
export interface Store extends Reader {
  /** Everything written inside is saved together, then announced. */
  change<T>(work: (w: Writer) => Promise<T>): Promise<T>;
  onChange(f: (c: Change) => void): void;
  /** Runs inside the same save, so what it writes is kept or lost with the change itself. */
  beforeSave(f: (sql: Sql, c: Change) => Promise<void>): void;
}

const ownerOf = (coll: Coll, user: string) => (isMine(coll) ? user : '');

function reader(sql: Sql): Reader {
  return {
    async all(coll, user = '') {
      const rows = await sql.query('SELECT id, data FROM docs WHERE coll = $1 AND owner = $2 ORDER BY seq', [coll, ownerOf(coll, user)]);
      return rows.map((r) => ({ ...r.data, id: r.id }));
    },
    async get(coll, docId, user = '') {
      const [r] = await sql.query('SELECT data FROM docs WHERE coll = $1 AND owner = $2 AND id = $3', [coll, ownerOf(coll, user), docId]);
      return r ? { ...r.data, id: docId } : null;
    },
  };
}

export function openStore(db: Db): Store {
  const listeners: ((c: Change) => void)[] = [];
  const guards: ((sql: Sql, c: Change) => Promise<void>)[] = [];

  return {
    ...reader(db),
    onChange: (f) => void listeners.push(f),
    beforeSave: (f) => void guards.push(f),
    async change(work) {
      const made: Change[] = [];
      const out = await db.tx(async (sql) => {
        made.length = 0;
        const read = reader(sql);
        const note = async (c: Change) => {
          for (const g of guards) await g(sql, c);
          made.push(c);
        };
        const w: Writer = {
          ...read,
          sql,
          async save(coll, docId, data, user = '') {
            if (!/^[\w.-]{1,120}$/.test(docId)) throw new Problem(400, 'That id can’t be used.');
            const clean = shape(SHAPES[coll])(data);
            if (!clean) throw new Problem(400, 'That can’t be saved.');
            const owner = ownerOf(coll, user);
            const old = await read.get(coll, docId, user);
            await sql.query(
              'INSERT INTO docs (coll, owner, id, data) VALUES ($1, $2, $3, $4) ON CONFLICT (coll, owner, id) DO UPDATE SET data = excluded.data, at = now()',
              [coll, owner, docId, JSON.stringify(clean)],
            );
            const doc = { ...clean, id: docId } as Docs[typeof coll];
            await note({ coll, owner, id: docId, doc, old });
            return doc;
          },
          async drop(coll, docId, user = '') {
            const owner = ownerOf(coll, user);
            const old = await read.get(coll, docId, user);
            await sql.query('DELETE FROM docs WHERE coll = $1 AND owner = $2 AND id = $3', [coll, owner, docId]);
            if (old) await note({ coll, owner, id: docId, doc: null, old });
          },
          async firstTime(key) {
            return (await sql.query('INSERT INTO seen (key) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key', [key])).length === 1;
          },
          async ticketNo(want, docId) {
            const others = (await read.all('tickets')).filter((t) => t.id !== docId);
            if (want && /^DSN-\d{1,6}$/.test(want) && !others.some((t) => t.no === want)) return want;
            return `DSN-${Math.max(0, ...others.map((t) => Number(String(t.no).replace(/\D/g, '')) || 0)) + 1}`;
          },
        };
        return work(w);
      });
      for (const c of made) for (const f of listeners) f(c);
      return out;
    },
  };
}
