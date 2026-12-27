// The Basil server: accounts, live updates over one event stream, files, Figma, WhatsApp, Tomato and agents.
import { COLLS, FULL, type Capture, type Coll, type Docs, type Person } from '../../../shared/model.ts';
import {
  extend,
  Friendly,
  get,
  receive,
  receiveOne,
  update,
  type Backend,
  type Peer,
  type State,
  type Track,
  type Weather,
} from './store.ts';

interface Session {
  basil: true;
  first: boolean;
  user: Person | null;
}
interface Everything {
  me: Person;
  people: Person[];
  docs: { [C in Coll]: Docs[C][] };
  server: State['server'];
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const file = body instanceof Blob;
  const type = file ? body.type || 'application/octet-stream' : 'application/json';
  const r = await fetch(url, {
    method,
    headers: body ? { 'content-type': type } : {},
    body: file ? body : body ? JSON.stringify(body) : undefined,
  });
  const answer = await r.json().catch(() => ({}));
  if (!r.ok) throw answer.error ? new Friendly(answer.error) : new Error(`${r.status}`);
  return answer;
}

export async function serverBackend(): Promise<Backend | null> {
  const isJson = (r: Response) => r.ok && r.headers.get('content-type')?.includes('json');
  const session: Session | null = await fetch('/api/session')
    .then((r) => (isJson(r) ? r.json() : null))
    .catch(() => null);
  if (!session?.basil) return null;

  async function load() {
    const all = await call<Everything>('GET', '/api/state');
    COLLS.forEach((c) => receive(c, all.docs[c]));
    update({
      people: all.people,
      me: all.me.id,
      access: all.me.access ?? FULL,
      admin: all.me.role === 'admin',
      server: all.server,
      warning: '',
      ready: true,
    });
    if (all.server.spotify) extend({ spotify: spotify(all.server.spotify === 'on') });
    if (all.server.weather)
      extend({
        weather: {
          credit: { name: 'Open-Meteo', url: 'https://open-meteo.com' },
          now: ({ key }) => call<Weather>('GET', `/api/weather?at=${encodeURIComponent(key)}`),
        },
      });
    if (all.server.figma) extend({ figma: (ref, options) => call<Capture>('POST', '/api/figma/capture', { ...ref, ...options }) });
  }
  /** Spotify is one account for each person, so what it can do depends on whether you signed in. */
  const spotify = (signedIn: boolean): Backend['spotify'] => ({
    now: () => call<{ track: Track | null }>('GET', '/api/spotify/now').then((r) => r.track),
    search: (words) => call<{ tracks: Track[] }>('GET', `/api/spotify/search?q=${encodeURIComponent(words)}`).then((r) => r.tracks),
    steer: (what, uri) => call('POST', '/api/spotify/steer', { what, uri }),
    ...(!signedIn && { signIn: '/api/spotify/sign-in' }),
  });
  /* Who else is on the board you have open. Someone who hasn't moved for a while is taken to have left. */
  const GONE = 40_000;
  const EVERY = 60;
  let open: { board: string; peers: Map<string, Peer & { at: number }>; show: () => void; hello: () => void } | null = null;
  function meet({ who, board, ...at }: { who: string; board: string } & Pick<Peer, 'x' | 'y' | 'view' | 'call'>) {
    if (!open) return;
    const known = open.peers.has(who);
    if (board !== open.board) open.peers.delete(who);
    else open.peers.set(who, { ...open.peers.get(who), ...at, key: who, who, at: Date.now() });
    // Whoever just arrived doesn't know about the people who are sitting still.
    if (board === open.board && !known) open.hello();
    open.show();
  }

  function listen() {
    const events = new EventSource('/api/events');
    events.addEventListener('doc', (e) => {
      const { coll, id, doc } = JSON.parse(e.data);
      receiveOne(coll, id, doc);
    });
    events.addEventListener('here', (e) => meet(JSON.parse(e.data)));
    events.addEventListener('reload', () => void load().catch(() => {}));
    events.addEventListener('open', () => get().warning && void load().catch(() => {}));
    events.addEventListener('error', () => {
      update({ warning: 'Reconnecting to Basil.' });
      if (events.readyState !== EventSource.CLOSED) return;
      setTimeout(() => call<Session>('GET', '/api/session').then((s) => (s.user ? listen() : location.reload()), listen), 4000);
    });
  }

  return {
    kind: 'server',
    call,
    async set(coll, id, data) {
      const { doc } = await call<{ doc: Docs[typeof coll] }>('PUT', `/api/docs/${coll}/${encodeURIComponent(id)}`, data);
      // The server may correct a new document, such as giving a ticket the next free number.
      setTimeout(() => receiveOne(coll, id, doc));
    },
    update: (coll, id, part) => call('PATCH', `/api/docs/${coll}/${encodeURIComponent(id)}`, part),
    del: (coll, id) => call('DELETE', `/api/docs/${coll}/${encodeURIComponent(id)}`),
    setFace: (face) => call('PATCH', '/api/me', { face }),
    setPerson: (id, change) => call('PATCH', `/api/people/${id}`, change),
    company(board, onPeers) {
      let mine: Parameters<ReturnType<NonNullable<Backend['company']>>['tell']>[0] = {};
      let timer: number | undefined;
      const send = (body: object) => void call('POST', '/api/here', body).catch(() => {});
      const say = () => {
        timer = undefined;
        send({ board, ...mine });
      };
      const peers = new Map<string, Peer & { at: number }>();
      const show = () => onPeers([...peers.values()]);
      open = { board, peers, show, hello: () => (timer ??= window.setTimeout(say, EVERY)) };
      say();
      const still = setInterval(() => {
        say();
        for (const [who, p] of peers) if (Date.now() - p.at > GONE) peers.delete(who);
        show();
      }, GONE / 3);
      return {
        tell(at) {
          mine = { ...mine, ...at };
          timer ??= window.setTimeout(say, EVERY);
        },
        leave() {
          clearInterval(still);
          clearTimeout(timer);
          open = null;
          send({ board: '' });
        },
      };
    },
    upload: async (file) => (await call<{ url: string }>('POST', '/api/files', file)).url,
    async start() {
      if (!session.user) return update({ auth: { first: session.first }, ready: true });
      listen();
      await load().catch(() => update({ warning: 'Basil can’t be reached right now. Reload to try again.', ready: true }));
    },
  };
}
