// The Basil server: accounts, live updates over one event stream, files, Figma, WhatsApp, Tomato and agents.
import { COLLS, FULL, type Capture, type Coll, type Docs, type Person } from '../../../shared/model.ts';
import { extend, Friendly, get, receive, receiveOne, update, type Backend, type State } from './store.ts';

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
    if (all.server.figma) extend({ figma: (ref, options) => call<Capture>('POST', '/api/figma/capture', { ...ref, ...options }) });
  }
  function listen() {
    const events = new EventSource('/api/events');
    events.addEventListener('doc', (e) => {
      const { coll, id, doc } = JSON.parse(e.data);
      receiveOne(coll, id, doc);
    });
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
    setPerson: (id, change) => call('PATCH', `/api/people/${id}`, change),
    upload: async (file) => (await call<{ url: string }>('POST', '/api/files', file)).url,
    async start() {
      if (!session.user) return update({ auth: { first: session.first }, ready: true });
      listen();
      await load().catch(() => update({ warning: 'Basil can’t be reached right now. Reload to try again.', ready: true }));
    },
  };
}
