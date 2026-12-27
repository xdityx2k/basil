// Live updates: one long-lived event stream for each open Basil window.
import type { ServerResponse } from 'node:http';
import { isOnBoard, maySee, type Actor, type BoardDoc } from '../shared/model.ts';
import type { Change, Store } from './docs.ts';

interface Stream {
  res: ServerResponse;
  who: Actor;
}
type FindBoard = (id: string) => BoardDoc | undefined;
export interface Here {
  board: string;
  x?: number;
  y?: number;
  view?: { x?: number; y?: number; zoom?: number };
  /** When they asked everyone to come and look. */
  call?: number;
}

export function live(store: Store, boards: () => Promise<FindBoard>) {
  const streams = new Set<Stream>();
  const send = (s: Stream, event: string, data: unknown) => s.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const close = (s: Stream) => {
    streams.delete(s);
    s.res.end();
  };
  const tell = ({ coll, owner, id, doc, old }: Change, find: FindBoard) =>
    streams.forEach((s) => {
      const sees = (d: object | null) => !!d && maySee(s.who, coll, d, find);
      if (owner ? owner === s.who.id : sees(doc)) send(s, 'doc', { coll, id, doc });
      // It was deleted, or moved to a board this person can't open.
      else if (sees(old)) send(s, 'doc', { coll, id, doc: null });
    });
  /** Changes on boards wait to hear who may see them. The queue keeps everything in the order it was saved. */
  let last: Promise<void> = Promise.resolve();
  store.onChange((c) => {
    last = last.then(async () => tell(c, isOnBoard(c.coll) ? await boards() : () => undefined)).catch(() => {});
  });

  return {
    add(res: ServerResponse, who: Actor) {
      const s = { res, who };
      streams.add(s);
      const left = () => {
        streams.delete(s);
        if (![...streams].some((x) => x.who.id === who.id)) streams.forEach((x) => send(x, 'here', { who: who.id, board: '' }));
      };
      res.on('close', left);
      res.on('error', left);
      res.write(': hello\n\n');
    },
    async here(who: string, at: Here) {
      const find = await boards();
      const from = [...streams].find((s) => s.who.id === who)?.who;
      const mayOpen = (a: Actor) => maySee(a, 'items', { b: at.board }, find);
      if (at.board && !(from && mayOpen(from))) return;
      streams.forEach((s) => s.who.id !== who && (!at.board || mayOpen(s.who)) && send(s, 'here', { who, ...at }));
    },
    /** People, roles or boards changed, so every window reads everything again. */
    reload: () => streams.forEach((s) => send(s, 'reload', {})),
    /** What one person may do changed. From now on they are sent only what they may see. */
    allow: (who: Actor) => streams.forEach((s) => s.who.id === who.id && (s.who = who)),
    cut: (user: string) => streams.forEach((s) => s.who.id === user && close(s)),
    keepAlive: () => streams.forEach((s) => s.res.write(': still here\n\n')),
    closeAll: () => streams.forEach(close),
  };
}
