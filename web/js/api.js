// The Basil server: accounts, live updates over one event stream, files, Figma, WhatsApp, Tomato and agents.
import { S, SHARED, MINE, receive, receiveOne, emit } from './store.js';

export async function call(method, url, body) {
  const raw = body instanceof Blob;
  const r = await fetch(url, { method, headers: body && !raw ? { 'content-type': 'application/json' } : raw ? { 'content-type': body.type || 'application/octet-stream' } : {}, body: raw ? body : body && JSON.stringify(body), credentials: 'same-origin' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'Something went wrong. Try again.'); e.friendly = d.error; e.status = r.status; throw e; }
  return d;
}
export async function serverBackend() {
  const s = await fetch('/api/session', { headers: { accept: 'application/json' } }).then((r) => (r.ok && /json/.test(r.headers.get('content-type')) ? r.json() : null)).catch(() => null);
  if (!s?.basil) return null;
  const b = {
    kind: 'server',
    call,
    // The server may correct a new document, such as giving a ticket the next free number.
    set: async (c, id, d) => { const r = await call('PUT', `/api/docs/${c}/${encodeURIComponent(id)}`, d); setTimeout(() => receiveOne(c, id, r.doc)); },
    update: (c, id, d) => call('PATCH', `/api/docs/${c}/${encodeURIComponent(id)}`, d),
    del: (c, id) => call('DELETE', `/api/docs/${c}/${encodeURIComponent(id)}`),
    upload: async (file) => (await call('POST', '/api/files', file)).url,
    async start() {
      if (!s.user) { S.auth = { first: s.first }; S.ready = true; emit(); return; }
      let es;
      const load = async () => {
        const d = await call('GET', '/api/state');
        [...SHARED, ...MINE].forEach((c) => receive(c, d.docs[c] || []));
        S.people = d.people; S.me = d.me.id; S.admin = d.me.role === 'admin'; S.server = d.server; S.ready = true; S.note = '';
        if (d.server.figma) b.figma = (ref, o) => call('POST', '/api/figma/capture', { ...ref, ...o });
        emit();
      };
      const listen = () => {
        es = new EventSource('/api/events');
        es.addEventListener('doc', (e) => { const m = JSON.parse(e.data); receiveOne(m.coll, m.id, m.doc); });
        es.addEventListener('reload', () => load().catch(() => {}));
        es.addEventListener('open', () => { if (S.note) load().catch(() => {}); });
        es.onerror = () => { S.note = 'Reconnecting to Basil.'; emit(); if (es.readyState === 2) setTimeout(() => call('GET', '/api/session').then((x) => (x.user ? listen() : location.reload())).catch(listen), 4000); };
      };
      listen();
      await load().catch(() => { S.note = 'Basil can’t be reached right now. Reload to try again.'; S.ready = true; emit(); });
    },
  };
  return b;
}
