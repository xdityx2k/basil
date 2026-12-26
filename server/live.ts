// Live updates: one long-lived event stream for each open Basil window.
import type { ServerResponse } from 'node:http';
import { maySee, type Actor } from '../shared/model.ts';
import type { Store } from './docs.ts';

interface Stream {
  res: ServerResponse;
  who: Actor;
}

export function live(store: Store) {
  const streams = new Set<Stream>();
  const send = (s: Stream, event: string, data: unknown) => s.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const close = (s: Stream) => {
    streams.delete(s);
    s.res.end();
  };
  store.onChange(({ coll, owner, id, doc }) =>
    streams.forEach((s) => (owner ? owner === s.who.id : maySee(s.who, coll)) && send(s, 'doc', { coll, id, doc })),
  );

  return {
    add(res: ServerResponse, who: Actor) {
      const s = { res, who };
      streams.add(s);
      res.on('close', () => streams.delete(s));
      res.on('error', () => streams.delete(s));
      res.write(': hello\n\n');
    },
    /** People or roles changed, so every window reads everything again. */
    reload: () => streams.forEach((s) => send(s, 'reload', {})),
    /** What one person may do changed. From now on they are sent only what they may see. */
    allow: (who: Actor) => streams.forEach((s) => s.who.id === who.id && (s.who = who)),
    cut: (user: string) => streams.forEach((s) => s.who.id === user && close(s)),
    keepAlive: () => streams.forEach((s) => s.res.write(': still here\n\n')),
    closeAll: () => streams.forEach(close),
  };
}
