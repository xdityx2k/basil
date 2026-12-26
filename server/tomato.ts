// Tomato. Its real API is still to be agreed, so this speaks one plain, signed JSON message each way. README.md has both.
import crypto from 'node:crypto';
import { stageOf, type Docs, type Ticket } from '../shared/model.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import type { Store } from './docs.ts';
import { sign } from './signing.ts';

/** The parts of a ticket Tomato cares about. Empty when the ticket isn't marked for Tomato. */
const face = (t?: Ticket | null) => (t?.tom ? JSON.stringify([t.title, t.brief, t.stage, t.who, t.tags]) : '');

export type Tomato = ReturnType<typeof tomato>;
export function tomato(cfg: Config, db: Db, store: Store, nameOf: (who: string) => Promise<string>) {
  const on = !!cfg.tomatoUrl;
  if (on)
    store.beforeSave(async (sql, c) => {
      const { old } = c;
      if (c.coll !== 'tickets') return;
      const now = face(c.doc as Docs['tickets'] | null);
      if (now && now !== face(old as Docs['tickets'] | null))
        await sql.query(
          "INSERT INTO outbox (ticket, due) VALUES ($1, date_trunc('milliseconds', now()) + interval '1.5 seconds') ON CONFLICT (ticket) DO UPDATE SET tries = 0, due = excluded.due",
          [c.id],
        );
    });

  async function message(t: Ticket) {
    const tags = await store.all('tags');
    return JSON.stringify({
      event: 'ticket.changed',
      ticket: {
        basil: t.no,
        tomato: t.tom === 'TOM' ? null : t.tom,
        title: t.title,
        brief: t.brief ?? '',
        status: stageOf(t.stage).tomato,
        stage: t.stage,
        designer: await nameOf(t.who),
        tags: (t.tags ?? []).map((id) => tags.find((x) => x.id === id)?.name).filter(Boolean),
        url: cfg.publicUrl && `${cfg.publicUrl}/#${t.id}`,
      },
    });
  }

  let busy = false;
  return {
    on,
    /** Sends what is waiting. Anything Tomato doesn't accept is tried again later, up to an hour apart. */
    async flush(now = new Date()) {
      if (busy || !on) return;
      busy = true;
      try {
        for (const row of await db.query('SELECT * FROM outbox WHERE due <= $1 ORDER BY due LIMIT 20', [now])) {
          const t = await store.get('tickets', row.ticket);
          if (!t?.tom) {
            await db.query('DELETE FROM outbox WHERE id = $1', [row.id]);
            continue;
          }
          const raw = await message(t);
          const r = await fetch(cfg.tomatoUrl, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-basil-signature': sign(cfg.tomatoSecret, raw) },
            body: raw,
            signal: AbortSignal.timeout(15_000),
          }).catch(() => null);
          if (!r?.ok) {
            await db.query('UPDATE outbox SET tries = tries + 1, due = $2 WHERE id = $1', [
              row.id,
              new Date(now.getTime() + Math.min(3_600_000, 5000 * 2 ** row.tries)),
            ]);
            continue;
          }
          // Only if it hasn't changed again since it was read.
          await db.query('DELETE FROM outbox WHERE id = $1 AND due = $2', [row.id, row.due]);
          const answer = (await r.json().catch(() => null)) as { id?: unknown } | null;
          const id = answer?.id;
          if (typeof id === 'string' && /^[\w-]{1,60}$/.test(id))
            await store.change(async (w) => {
              const cur = await w.get('tickets', t.id);
              if (cur && cur.tom !== id) await w.save('tickets', cur.id, { ...cur, tom: id });
            });
        }
      } finally {
        busy = false;
      }
    },
    /** News from Tomato about one ticket. False if no ticket matches. */
    receive: (b: { basil?: string; tomato?: string; status?: string; message?: string }) =>
      store.change(async (w) => {
        const t = (await w.all('tickets')).find((x) => (b.basil && x.no === b.basil) || (b.tomato && x.tom === b.tomato));
        if (!t) return false;
        const status = String(b.status ?? '').slice(0, 80);
        const moved = !!status && status !== t.tomState;
        if (moved || (b.tomato && t.tom !== b.tomato))
          await w.save('tickets', t.id, {
            ...t,
            ...(status && { tomState: status }),
            ...(b.tomato && { tom: String(b.tomato).slice(0, 60) }),
          });
        if (moved || b.message) {
          const at = new Date();
          await w.save('messages', `tom-${at.getTime()}${crypto.randomBytes(3).toString('hex')}`, {
            who: 'Tomato',
            src: 'Tomato',
            time: at.toISOString(),
            text: String(b.message || `${t.title} moved to ${status}.`).slice(0, 2000),
            fb: t.id,
            tags: t.tags ?? [],
            order: at.getTime(),
          });
        }
        return true;
      }),
  };
}
