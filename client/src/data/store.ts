// Everything the screens show lives in this store. Screens change it with put, patch and drop, and see the change at once;
// saving happens behind them, through one of three backends with the same shape:
//   server.ts  the Basil server (accounts, live updates, Figma, WhatsApp, agents)
//   claude.ts  the same app as a Claude artifact
//   sample.ts  the bundled example data, where nothing is kept
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import {
  FULL,
  levelIn,
  mayChange,
  type Access,
  type BoardDoc,
  type AreaId,
  type Capture,
  type Coll,
  type Docs,
  type FaceId,
  type FigmaRef,
  type Person,
} from '../../../shared/model.ts';
import { toast } from '../nav.ts';

/** Someone who has the same board open right now. */
export interface Peer {
  key: string;
  who: string;
  x?: number;
  y?: number;
  /** What they are looking at: the middle of their screen, and how far they zoomed in. */
  view?: View;
  /** When they last asked everyone to come and look, in milliseconds. */
  call?: number;
}
export interface View {
  x: number;
  y: number;
  zoom: number;
}
export interface Company {
  tell(at: Pick<Peer, 'x' | 'y' | 'view' | 'call'>): void;
  leave(): void;
}

export interface Place {
  name: string;
  /** How the weather service knows it. */
  key: string;
}
export type Sky = 'clear' | 'cloudy' | 'grey' | 'fog' | 'rain' | 'storm' | 'snow';
export interface Weather {
  /** Degrees Celsius. */
  now: number;
  feels?: number;
  phrase: string;
  sky: Sky;
  day: boolean;
  humidity?: number;
  /** Kilometres an hour. */
  wind?: number;
}
export interface Track {
  uri: string;
  name: string;
  by: string;
  url?: string;
  cover?: string;
  playing?: boolean;
}
export interface Spotify {
  /** What is playing, or null when nothing is. */
  now(): Promise<Track | null>;
  search(words: string): Promise<Track[]>;
  /** Where Basil may steer the player. Elsewhere, a song opens in Spotify. */
  steer?(what: 'play' | 'pause' | 'next' | 'previous', uri?: string): Promise<unknown>;
  /** Where to sign in first. Missing: signed in. */
  signIn?: string;
}

export interface Backend {
  kind: 'server' | 'claude' | 'sample';
  start(): Promise<void> | void;
  set?<C extends Coll>(coll: C, id: string, data: Omit<Docs[C], 'id'>): Promise<unknown> | null;
  update?<C extends Coll>(coll: C, id: string, part: Partial<Docs[C]>): Promise<unknown> | null;
  del?(coll: Coll, id: string): Promise<unknown> | null;
  upload?(file: Blob): Promise<string>;
  figma?(ref: FigmaRef, options: { picture: boolean; comments: boolean }): Promise<Capture>;
  /** Asks Claude, and reads its answer as JSON. */
  ai?(prompt: string): Promise<unknown>;
  /** Super admins: sets someone's team and what they may do. For NEWCOMERS, it is what people start with. */
  setPerson?(id: string, change: Pick<Person, 'team' | 'access'>): Promise<unknown>;
  /** Chooses the character others see next to your work. */
  setFace(face: FaceId): Promise<unknown>;
  /** Joins the people on a board. `onPeers` hears everyone else whenever anyone moves. */
  company?(board: string, onPeers: (peers: Peer[]) => void): Company;
  weather?: {
    now(place: Place): Promise<Weather>;
    /** Without it, the place is wherever this device is. */
    find?(words: string): Promise<Place[]>;
    /** Who has to be named for it. */
    credit: { name: string; url: string };
  };
  spotify?: Spotify;
  desktop?: { installed: boolean; go: () => void };
  call?<T = Record<string, never>>(method: string, url: string, body?: unknown): Promise<T>;
}

export const NEWCOMERS = '*';

type Lists = { [C in Coll]: Docs[C][] };
export interface State extends Lists {
  people: Person[];
  me: string;
  admin: boolean;
  access: Access;
  /** What people who open Basil start with, where a link lets them in. */
  newcomers?: Pick<Person, 'team' | 'access'>;

  /** The first screen can be drawn. */
  ready: boolean;
  /** A problem worth telling everyone about, shown at the top. */
  warning: string;
  /** Set when someone has to sign in first. */
  auth: { first: boolean } | null;
  server: { figma?: boolean; whatsapp?: boolean; tomato?: boolean; weather?: boolean; spotify?: 'on' | 'off' };
  backend: Backend;
}

const nothing: Backend = { kind: 'sample', start() {}, setFace: async () => {} };
export const useBasil = create<State>()(() => ({
  tickets: [],
  rounds: [],
  feedback: [],
  tags: [],
  projects: [],
  sprints: [],
  comments: [],
  likes: [],
  goals: [],
  messages: [],
  letters: [],
  boards: [],
  notes: [],
  items: [],
  tasks: [],
  mynotes: [],
  myitems: [],
  prefs: [],
  marks: [],
  people: [],
  me: '',
  admin: true,
  access: FULL,
  ready: false,
  warning: '',
  auth: null,
  server: {},
  backend: nothing,
}));
export const get = useBasil.getState;
export const update = (part: Partial<State>) => useBasil.setState(part);
/** Backends learn what they can do a little after they start, so a change replaces the object and the screens notice. */
export const extend = (part: Partial<Backend>) => update({ backend: { ...get().backend, ...part } });

const setList = <C extends Coll>(coll: C, list: Docs[C][]) => update({ [coll]: list } as unknown as Partial<State>);
/** The same content, whichever order its fields come in. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => k in y && same(x[k], y[k]));
}
/** Keeps every object that didn't really change, so only what did is redrawn. */
export function reuse<T extends { id: string }>(old: T[], next: T[]) {
  const known = new Map(old.map((x) => [x.id, x]));
  const out = next.map((x) => {
    const was = known.get(x.id);
    return was && same(was, x) ? was : x;
  });
  return out.length === old.length && out.every((x, i) => x === old[i]) ? old : out;
}
const listOf = <C extends Coll>(coll: C) => get()[coll] as Docs[C][];

/** An error whose message is meant for the person using Basil. */
export class Friendly extends Error {}
export const friendly = (e: unknown, otherwise: string) => (e instanceof Friendly ? e.message : otherwise);

/* Saving: one write at a time per document, so a slow save can never undo a newer one. */
const FAILED = 'That change didn’t save. Check your connection and try again.';
/** Work saved on this device can be on screen before the backend is there. Changes made in that moment wait for it. */
let connect: () => void;
const connected = new Promise<void>((r) => (connect = r));
export const connectTo = (backend: Backend) => {
  update({ backend });
  connect();
};

const queues = new Map<string, (() => Promise<unknown> | null | undefined)[]>();
const isSaving = (coll: Coll, id: string) => queues.has(`${coll}/${id}`);

async function save(coll: Coll, id: string, write: () => Promise<unknown> | null | undefined) {
  const key = `${coll}/${id}`;
  const waiting = queues.get(key);
  if (waiting) return void waiting.push(write);
  const queue = [write];
  queues.set(key, queue);
  await connected;
  while (queue.length) {
    try {
      await queue[0]!();
      if (get().warning === FAILED) update({ warning: '' });
    } catch (e) {
      update({ warning: friendly(e, FAILED) });
    }
    queue.shift();
  }
  queues.delete(key);
}

/* What you may do here. The server checks the same rule again. */
const actor = (s: State) => ({ id: s.me, admin: s.admin, access: s.access });
export const useLevel = (area: AreaId) => useBasil((s) => levelIn(actor(s), area));
const finder = (s: State) => (id: string) => s.boards.find((b: BoardDoc) => b.id === id);
export const useMayChange = <C extends Coll>(coll: C, doc: Docs[C]) => useBasil((s) => mayChange(actor(s), coll, doc, doc, finder(s)));
export const useActor = () => useBasil(useShallow(actor));
function allowed<C extends Coll>(coll: C, old: Docs[C] | undefined, next: Docs[C] | null) {
  const ok = mayChange(actor(get()), coll, old ?? null, next, finder(get()));
  if (!ok) toast('You can look at this, but not change it. A super admin can give you access.');
  return ok;
}

export function put<C extends Coll>(coll: C, doc: Docs[C]) {
  const list = listOf(coll);
  if (
    !allowed(
      coll,
      list.find((x) => x.id === doc.id),
      doc,
    )
  )
    return doc;
  setList(coll, list.some((x) => x.id === doc.id) ? list.map((x) => (x.id === doc.id ? doc : x)) : [...list, doc]);
  const { id, ...data } = structuredClone(doc);
  save(coll, id, () => get().backend.set?.(coll, id, data as Omit<Docs[C], 'id'>));
  return doc;
}
export function patch<C extends Coll>(coll: C, id: string, change: Partial<Docs[C]>) {
  const old = listOf(coll).find((x) => x.id === id);
  if (!old || !allowed(coll, old, { ...old, ...change })) return;
  setList(
    coll,
    listOf(coll).map((x) => (x.id === id ? { ...x, ...change } : x)),
  );
  const part = structuredClone(change);
  save(coll, id, () => get().backend.update?.(coll, id, part));
}
export function drop(coll: Coll, id: string) {
  const old = listOf(coll).find((x) => x.id === id);
  if (!old || !allowed(coll, old, null)) return;
  setList(coll, listOf(coll).filter((x) => x.id !== id) as never);
  save(coll, id, () => get().backend.del?.(coll, id));
}

/* What the backend sends in. Anything still being saved here keeps its local copy. */
export function receive<C extends Coll>(coll: C, docs: Docs[C][]) {
  const mine = new Map(
    listOf(coll)
      .filter((x) => isSaving(coll, x.id))
      .map((x) => [x.id, x]),
  );
  // Something deleted here a moment ago must not come back while its deletion is still being saved.
  const fresh = docs.flatMap((x) => (isSaving(coll, x.id) ? (mine.get(x.id) ?? []) : x));
  const old = listOf(coll);
  const next = reuse(old, [...fresh, ...[...mine.values()].filter((m) => !docs.some((x) => x.id === m.id))]);
  if (next !== old) setList(coll, next);
}
export function receiveOne<C extends Coll>(coll: C, id: string, doc: Docs[C] | null) {
  if (isSaving(coll, id)) return;
  const list = listOf(coll);
  if (
    doc &&
    same(
      list.find((x) => x.id === id),
      doc,
    )
  )
    return;
  if (!doc)
    setList(
      coll,
      list.filter((x) => x.id !== id),
    );
  else setList(coll, list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? doc : x)) : [...list, doc]);
}
