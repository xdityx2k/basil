// Basil as a Claude artifact: shared data in the artifact's database, private things in each person's own corner of it.
import {
  FULL,
  MINE,
  SHARED,
  faceOf,
  isMine,
  readAccess,
  teamOf,
  type Capture,
  type Coll,
  type Docs,
  type FigmaRef,
  type Person,
} from '../../../shared/model.ts';
import {
  extend,
  Friendly,
  get,
  receive,
  reuse,
  update,
  useBasil,
  NEWCOMERS,
  type Backend,
  type Peer,
  type Place,
  type Sky,
  type Spotify,
  type Track,
  type Weather,
  type State,
  type View,
} from './store.ts';
import { now } from './time.ts';

/* The parts of Claude's page runtime used here. */
interface Snap {
  id: string;
  exists: boolean;
  data(): Record<string, unknown>;
  metadata?: { fromCache?: boolean };
}
interface ListSnap {
  docs: Snap[];
  empty: boolean;
  metadata?: { fromCache?: boolean };
}
interface DocRef {
  set(d: object): Promise<void>;
  update(d: object): Promise<void>;
  delete(): Promise<void>;
  onSnapshot(f: (s: Snap) => void, lost?: () => void): void;
}
interface Database {
  doc(path: string): DocRef;
  collection(path: string): { onSnapshot(f: (s: ListSnap) => void, lost?: () => void): void };
}
interface User {
  id(): Promise<string>;
  isOwner(): Promise<boolean>;
  canEdit?(): Promise<boolean>;
  profiles(ids: string[]): Promise<Record<string, { name?: string } | undefined>>;
}
interface ToolResult {
  structuredContent?: unknown;
  content?: { type: string; text?: string; data?: string; mimeType?: string }[];
}
interface Mcp {
  callTool(server: string, tool: string, input: object): Promise<ToolResult>;
}
interface RoomPeer {
  peer: string;
  by: string | null;
  sameTab: boolean;
  kind: string;
  presence: Record<string, unknown>;
}
interface Room {
  join(name: string): Promise<Room>;
  presence(patch: Record<string, unknown>): Promise<void>;
  onPeers(f: (change: { peers: readonly RoomPeer[] }) => void, lost?: () => void): () => void;
  leave(): Promise<void>;
}
interface Parts {
  room: Room;
  db: Database;
  user: User;
  assets: { upload(file: Blob): Promise<{ id: string }> };
  sample: { json(prompt: string): Promise<unknown> };
  mcp: Mcp;
  desktop: { install?: { state(): string | Promise<string>; open?(): void; request(): void } };
}
declare global {
  interface Window {
    claude?: { use<K extends keyof Parts>(name: K): Promise<Parts[K] | null> };
  }
}

const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
const use = <K extends keyof Parts>(name: K): Promise<Parts[K] | null> =>
  window.claude?.use(name).catch(() => null) ?? Promise.resolve(null);

export async function claudeBackend(): Promise<Backend | null> {
  if (!window.claude) return null;
  showKept();
  const [waitingDb, waitingUser] = [use('db'), use('user')];
  const optional = { assets: use('assets'), sample: use('sample'), mcp: use('mcp'), room: use('room'), desktop: use('desktop') };
  const [found, user] = await Promise.all([within(waitingDb, 12000), within(waitingUser, 12000)]);
  if (!found) return null;
  const db = found;
  const uid = (await user?.id().catch(() => '')) ?? '';

  const mine = `data/users/${uid}`;
  const PLACES: Partial<Record<Coll, string>> = {
    tasks: mine,
    mynotes: `${mine}/lists/notes`,
    myitems: `${mine}/lists/items`,
    prefs: `${mine}/lists/prefs`,
    marks: `${mine}/lists/marks`,
  };
  const place = (c: Coll) => PLACES[c] ?? c;
  const write = (c: Coll, id: string, f: (d: DocRef) => Promise<void>) =>
    isMine(c) && !uid ? null : f(db.doc(`${place(c)}/${id}`)).catch(refused);

  return {
    kind: 'claude',
    set: (c, id, data) => write(c, id, (d) => d.set(data)),
    update: (c, id, part) => write(c, id, (d) => d.update(part)),
    // Kept apart from 'members', which everyone may write to about themselves.
    setPerson: (id, change) =>
      db
        .doc('config/access')
        .set({ value: { ...allowedTo, [id]: change } })
        .catch(refused),
    setFace: (face) => db.doc(`members/${uid}`).set({ at: now(), face }).catch(refused),
    del: (c, id) => write(c, id, (d) => d.delete()),
    start() {
      // The first screen needs these. The rest fills in as it arrives.
      const waiting = new Set<string>(['tickets', 'rounds', 'tags', 'goals', 'people', ...(uid ? ['tasks', 'prefs'] : [])]);
      const slow = setTimeout(() => waiting.size && update({ warning: 'Still trying to reach your data.' }), 10000);
      const arrived = (what: string) => {
        if (!waiting.delete(what) || waiting.size) return;
        clearTimeout(slow);
        update({ ready: true, ...(get().warning.startsWith('Still') && { warning: '' }) });
        keepUpToDate();
      };
      const lost = (what: string) => () => {
        update({ warning: 'Lost touch with your data. Reload to try again.' });
        arrived(what);
      };
      const read = (s: ListSnap) => s.docs.map((x) => ({ ...x.data(), id: x.id }));
      const isFresh = (s: ListSnap) => !s.metadata?.fromCache || !s.empty;
      for (const c of [...SHARED, ...(uid ? MINE : [])])
        db.collection(place(c)).onSnapshot((s) => {
          receive(c, read(s) as unknown as Docs[typeof c][]);
          if (isFresh(s)) arrived(c);
        }, lost(c));
      watchPeople(db, user, uid, read, isFresh, () => arrived('people'), lost('people'));
      user &&
        (user.canEdit?.() ?? user.isOwner()).then(
          (admin) => update({ admin: !!admin }),
          () => {},
        );

      optional.assets.then((a) => a && extend({ upload: async (file) => `/_blob/${(await a.upload(file)).id}` }));
      optional.sample.then((s) => s && extend({ ai: (prompt) => s.json(prompt) }));
      optional.mcp.then(
        (m) => m && extend({ figma: (ref, options) => readFigma(m, ref, options), weather: accuWeather(m), spotify: spotify(m) }),
      );
      optional.room.then((r) => r && extend({ company: (board, onPeers) => companyIn(r, board, onPeers) }));
      optional.desktop.then(
        async (d) => {
          const install = d?.install;
          const state = await install?.state();
          if (install && (state === 'available' || state === 'installed'))
            extend({
              desktop: { installed: state === 'installed', go: () => (state === 'installed' ? install.open?.() : install.request()) },
            });
        },
        () => {},
      );
    },
  };
}

/* The team's work as this device last saw it, so Basil opens on something real while the database answers.
   Conversations and private tasks and notes are never kept here. */
const KEPT_AT = 'basil:last';
const KEPT = [...SHARED.filter((c) => c !== 'letters'), 'prefs', 'people', 'me', 'access'] as const;
function showKept() {
  try {
    const kept: Partial<State> | null = JSON.parse(localStorage.getItem(KEPT_AT) ?? 'null');
    if (kept?.tickets && kept.people) update({ ...kept, ready: true });
  } catch {
    /* nothing kept, or storage is off here */
  }
}
function keepUpToDate() {
  let timer: number | undefined;
  const keep = () => {
    clearTimeout(timer);
    timer = undefined;
    const s = get();
    try {
      localStorage.setItem(KEPT_AT, JSON.stringify(Object.fromEntries(KEPT.map((k) => [k, s[k]]))));
    } catch {
      /* full, or off: the next visit simply waits for the database */
    }
  };
  useBasil.subscribe(() => (timer ??= window.setTimeout(keep, 2000)));
  addEventListener('pagehide', keep);
  keep();
}

function refused(e: { code?: string }) {
  if (e?.code === 'invalid_argument' || e?.code === 'permission_denied')
    throw new Friendly('You can look around, but you need edit access to change this.');
  throw e;
}

type Allowed = Record<string, Pick<Person, 'team' | 'access'>>;
let allowedTo: Allowed = {};

/** The team is a list the owner wrote, plus everyone who has opened the page. */
function watchPeople(
  db: Database,
  user: User | null,
  uid: string,
  read: (s: ListSnap) => { id: string }[],
  isFresh: (s: ListSnap) => boolean,
  arrived: () => void,
  lost: () => void,
) {
  let base: Person[] = [];
  let members: { id: string; role?: string; face?: string }[] = [];
  let names: Record<string, string> = {};
  const show = () => {
    const known = base.map((p) => {
      const m = members.find((x) => x.id === p.uid);
      return { ...p, name: names[p.uid ?? ''] || p.name, role: m?.role, face: faceOf(m?.face ?? p.face) };
    });
    const others = members
      .filter((m) => !base.some((p) => p.uid === m.id))
      .map((m) => ({ id: m.id, uid: m.id, name: names[m.id] ?? '', face: faceOf(m.face) }));
    const people = [...known, ...others].map((p) => {
      const given = allowedTo[p.id] ?? allowedTo[NEWCOMERS];
      return { ...p, team: teamOf(given?.team).id, access: given?.access ? readAccess(given.access) : FULL };
    });
    const mine = people.find((p) => p.uid === uid);

    update({ people: reuse(get().people, people), me: mine?.id || uid || get().me, access: mine?.access ?? FULL });
  };
  const findNames = async () => {
    const ids = [...new Set([uid, ...base.map((p) => p.uid ?? ''), ...members.map((m) => m.id)])].filter(Boolean);
    const found = (ids.length && (await user?.profiles(ids).catch(() => null))) || {};
    names = { ...names, ...Object.fromEntries(ids.flatMap((id) => (found[id]?.name ? [[id, found[id].name]] : []))) };
    show();
  };
  db.doc('config/people').onSnapshot((s) => {
    base = (s.exists && (s.data().value as Person[])) || [];
    show();
    void findNames();
    arrived();
  }, lost);
  db.doc('config/access').onSnapshot((s) => {
    allowedTo = (s.exists && (s.data().value as Allowed)) || {};
    const set = allowedTo[NEWCOMERS];
    update({ newcomers: { team: teamOf(set?.team).id, access: set?.access ? readAccess(set.access) : FULL } });
    show();
  });
  db.collection('members').onSnapshot((s) => {
    members = read(s);
    show();
    void findNames();
    if (uid && isFresh(s) && !s.metadata?.fromCache && !members.some((m) => m.id === uid))
      db.doc(`members/${uid}`)
        .set({ at: now() })
        .catch(() => {});
  });
}

/** The people who have the same board open, through the page's own live channel. Everything heard there is checked before use. */
function companyIn(room: Room, board: string, onPeers: (peers: Peer[]) => void) {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const viewOf = (v: unknown): View | undefined => {
    const [x, y, zoom] = ['x', 'y', 'zoom'].map((k) => num((v as Record<string, unknown> | undefined)?.[k]));
    return x == null || y == null || !zoom ? undefined : { x, y, zoom };
  };
  let left = false;
  let here: Room | undefined;
  const joining = room.join(board.toLowerCase()).then(
    (r) => {
      here = r;
      if (left) return void r.leave();
      r.onPeers(({ peers }) => {
        const personFor = (uid: string) => get().people.find((p) => p.uid === uid)?.id ?? uid;
        onPeers(
          peers
            .filter((p) => !p.sameTab && p.kind === 'viewer' && p.by)
            .map((p) => ({
              key: p.peer,
              who: personFor(p.by!),
              x: num(p.presence.x),
              y: num(p.presence.y),
              view: viewOf(p.presence.view),
              call: num(p.presence.call),
            })),
        );
      });
    },
    () => {},
  );
  return {
    tell: (at: object) => void joining.then(() => here?.presence({ ...at })).catch(() => {}),
    leave() {
      left = true;
      void here?.leave().catch(() => {});
    },
  };
}

/** Uses one of the person's own connectors, and says what to do when it can't. */
const ask = (mcp: Mcp, server: string, tool: string, input: object, otherwise = `${server} didn’t answer. Try again in a moment.`) =>
  mcp.callTool(server, tool, input).catch((e) => {
    const says: Record<string, string> = {
      needs_reauth: `Your ${server} connector needs you to sign in again in Claude’s settings.`,
      server_not_connected: `Connect ${server} in Claude’s settings first, then try again.`,
      denied: `Basil needs your permission to read from ${server}.`,
    };
    throw new Friendly(says[e?.code] ?? otherwise);
  });

interface AccuPlace {
  name?: string;
  locationKey?: string | number;
}
interface AccuNow {
  isDayTime?: boolean;
  iconCode?: number;
  phrase?: string;
  temperature?: string;
  temperatureValue?: number;
  realFeel?: string | number;
}
/** AccuWeather numbers its pictures of the sky: https://developer.accuweather.com/weather-icons */
function skyOf(icon = 0): Sky {
  if ([1, 2, 3, 33, 34, 35].includes(icon)) return 'clear';
  if ([4, 5, 6, 36, 37, 38].includes(icon)) return 'cloudy';
  if (icon === 11) return 'fog';
  if ([15, 16, 17, 41, 42].includes(icon)) return 'storm';
  if ([12, 13, 14, 18, 26, 39, 40].includes(icon)) return 'rain';
  return (icon >= 19 && icon <= 29) || icon === 43 || icon === 44 ? 'snow' : 'grey';
}
const degrees = (v: unknown) => {
  const n = parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : undefined;
};
const accuWeather = (mcp: Mcp): Backend['weather'] => ({
  credit: { name: 'AccuWeather', url: 'https://www.accuweather.com' },
  async find(query) {
    const { results = [] } = parse<{ results: AccuPlace[] }>(
      await ask(mcp, 'AccuWeather', 'widgets-search-claude', { queryParams: { query } }),
    );
    return results.flatMap((r) => (r.name && r.locationKey ? [{ name: r.name, key: String(r.locationKey) }] : [])).slice(0, 5);
  },
  async now({ key }: Place): Promise<Weather> {
    const queryParams = { locationKey: key, unit: 'metric', lang: 'en' };
    const { currentConditions: c } = parse<{ currentConditions: AccuNow }>(
      await ask(mcp, 'AccuWeather', 'widgets-current-claude', { queryParams }),
    );
    const now = degrees(c?.temperatureValue ?? c?.temperature);
    if (!c || now == null) throw new Friendly('AccuWeather has nothing for that place right now.');
    return { now, feels: degrees(c.realFeel), phrase: String(c.phrase ?? ''), sky: skyOf(c.iconCode), day: c.isDayTime !== false };
  },
});

interface SpotifyThing {
  uri?: string;
  entity_type?: string;
  name?: string;
  creators?: { name?: string }[];
  artists?: { name?: string }[];
  url?: string;
  is_playing?: boolean;
}
const trackOf = (t: SpotifyThing): Track[] =>
  t.uri && t.name
    ? [
        {
          uri: t.uri,
          name: t.name,
          by: (t.creators ?? t.artists ?? []).flatMap((c) => c.name ?? []).join(', '),
          url: t.url?.startsWith('https://open.spotify.com/') ? t.url : undefined,
          playing: t.is_playing !== false,
        },
      ]
    : [];
/** Claude's Spotify connector can look things up, but not press play. */
const spotify = (mcp: Mcp): Spotify => ({
  async now() {
    const got = parse<SpotifyThing & { item?: SpotifyThing; track?: SpotifyThing; entities?: SpotifyThing[] }>(
      await ask(mcp, 'Spotify', 'get_currently_playing', {}),
    );
    const playing = got.item ?? got.track ?? got.entities?.[0] ?? got;
    return trackOf({ ...playing, is_playing: got.is_playing ?? playing.is_playing })[0] ?? null;
  },
  async search(prompt) {
    const { entities = [] } = parse<{ entities: SpotifyThing[] }>(
      await ask(mcp, 'Spotify', 'search', { prompt, language: 'en-US', limit: 6 }),
    );
    return entities.flatMap(trackOf);
  },
});

interface FigmaFrame {
  original_width?: number;
  original_height?: number;
  width?: number;
  height?: number;
}
interface FigmaThread {
  users?: Record<string, { handle?: string } | undefined>;
  comments?: {
    id: string | number;
    parentId?: string | number | null;
    userId: string;
    message?: string;
    createdAt?: string;
    position?: { x: number; y: number; nodeId?: string } | null;
  }[];
}
/** Reads a frame and its comments through the person's own Figma connector. */
async function readFigma(mcp: Mcp, ref: FigmaRef, { picture, comments }: { picture: boolean; comments: boolean }): Promise<Capture> {
  const call = (tool: string, input: object) =>
    ask(
      mcp,
      'Figma',
      tool,
      { fileKey: ref.key, nodeId: ref.node, ...input },
      'Figma didn’t answer. Check that you can open that frame, then try again.',
    );
  const [shot, thread] = await Promise.all([
    picture ? call('get_screenshot', { maxDimension: 4096, enableBase64Response: true }) : null,
    comments ? call('get_comments', {}) : null,
  ]);
  const frame = parse<FigmaFrame>(shot);
  const { users = {}, comments: list = [] } = parse<FigmaThread>(thread);
  const [w, h] = [frame.original_width, frame.original_height];
  const out: Capture = { comments: [] };

  const image = shot?.content?.find((c) => c.type === 'image');
  const { upload } = get().backend;
  if (image?.data && upload) {
    const bytes = Uint8Array.from(atob(image.data), (c) => c.charCodeAt(0));
    out.img = await upload(new File([bytes], 'frame.png', { type: image.mimeType || 'image/png' }));
    out.w = w || frame.width;
    out.h = h || frame.height;
  }
  const percent = (v: number, of: number) => Math.min(100, Math.max(0, (v / of) * 100));
  out.comments = list
    .map((c) => {
      const at = c.position?.nodeId === ref.node && w && h ? { x: percent(c.position.x, w), y: percent(c.position.y, h) } : {};
      return {
        id: String(c.id),
        re: c.parentId ? String(c.parentId) : '',
        who: users[c.userId]?.handle || 'Someone in Figma',
        text: String(c.message ?? ''),
        at: c.createdAt || now(),
        ...at,
      };
    })
    .filter((c) => c.text);
  return out;
}
function parse<T extends object>(r: ToolResult | null): Partial<T> {
  if (r?.structuredContent) return r.structuredContent as T;
  for (const c of r?.content ?? [])
    if (c.type === 'text') {
      try {
        return JSON.parse(c.text ?? '');
      } catch {
        /* not this part */
      }
    }
  return {};
}
