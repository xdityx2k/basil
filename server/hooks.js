// Messages from outside: WhatsApp's Cloud API, Figma webhooks, and Tomato both ways.
import crypto from 'node:crypto';

const sign = (secret, raw) => crypto.createHmac('sha256', secret).update(raw).digest('hex');
export const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const signed = (secret, raw, header) => !!secret && same(`sha256=${sign(secret, raw)}`, header || '');
export const TOMATO = { brief: 'Backlog', explore: 'In design', feedback: 'In review', refine: 'In design', done: 'Ready to build' };
const clock = (d) => d.toISOString();

export function whatsapp(cfg, db, body) {
  let n = 0;
  for (const e of body?.entry || []) for (const ch of e.changes || []) {
    const v = ch.value || {}, names = new Map((v.contacts || []).map((c) => [c.wa_id, c.profile?.name]));
    for (const m of v.messages || []) {
      const text = m.text?.body || m.image?.caption || m.video?.caption || m.document?.caption;
      if (!text || (cfg.whatsappFrom.length && !cfg.whatsappFrom.includes(String(m.from))) || !db.firstTime('wa:' + m.id)) continue;
      const at = (+m.timestamp || 0) * 1000 || Date.now();
      db.docs.save('messages', 'wa-' + crypto.createHash('sha1').update(String(m.id)).digest('hex').slice(0, 20), { who: names.get(m.from) || 'WhatsApp', src: 'WhatsApp', time: clock(new Date(at)), text, suggest: text.split('\n')[0].slice(0, 70), tags: [], order: at });
      n++;
    }
  }
  return n;
}

/* Tomato. Its real API is still to be agreed, so this speaks one plain, signed JSON message each way. README.md has both. */
export function tomato(cfg, db, nameOf) {
  const { q, docs } = db;
  const queue = (id) => { q('DELETE FROM outbox WHERE ticket = ?').run(id); q('INSERT INTO outbox (ticket, due) VALUES (?, ?)').run(id, Date.now() + 1500); };
  let last = new Map(docs.all('tickets').map((t) => [t.id, face(t)]));
  function face(t) { return t.tom ? JSON.stringify([t.title, t.brief, t.stage, t.who, t.tags]) : ''; }
  if (cfg.tomatoUrl) docs.onChange(({ coll, id, doc }) => { if (coll !== 'tickets') return; const f = doc ? face(doc) : ''; if (f && f !== last.get(id)) queue(id); last.set(id, f); });
  let busy = false;
  return {
    on: !!cfg.tomatoUrl,
    async flush(now = Date.now()) {
      if (busy || !cfg.tomatoUrl) return; busy = true;
      try {
        for (const row of q('SELECT * FROM outbox WHERE due <= ? ORDER BY id LIMIT 20').all(now)) {
          const t = docs.get('tickets', row.ticket);
          if (!t?.tom) { q('DELETE FROM outbox WHERE id = ?').run(row.id); continue; }
          const tags = docs.all('tags'), raw = JSON.stringify({ event: 'ticket.changed', ticket: { basil: t.no, tomato: t.tom === 'TOM' ? null : t.tom, title: t.title, brief: t.brief || '', status: TOMATO[t.stage], stage: t.stage, designer: nameOf(t.who), tags: (t.tags || []).map((i) => tags.find((x) => x.id === i)?.name).filter(Boolean), url: cfg.publicUrl && `${cfg.publicUrl}/#${t.id}` } });
          const r = await fetch(cfg.tomatoUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'x-basil-signature': 'sha256=' + sign(cfg.tomatoSecret, raw) }, body: raw, signal: AbortSignal.timeout(15000) }).catch(() => null);
          if (r?.ok) {
            q('DELETE FROM outbox WHERE id = ?').run(row.id);
            const d = await r.json().catch(() => null), cur = docs.get('tickets', t.id);
            if (cur && typeof d?.id === 'string' && /^[\w-]{1,60}$/.test(d.id) && cur.tom !== d.id) docs.save('tickets', cur.id, { ...cur, tom: d.id });
          } else q('UPDATE outbox SET tries = tries + 1, due = ? WHERE id = ?').run(now + Math.min(36e5, 5000 * 2 ** row.tries), row.id);
        }
      } finally { busy = false; }
    },
    receive(b) {
      const t = docs.all('tickets').find((x) => (b.basil && x.no === b.basil) || (b.tomato && x.tom === b.tomato));
      if (!t) return false;
      const status = String(b.status || '').slice(0, 80), moved = status && status !== t.tomState;
      if (moved || (b.tomato && t.tom !== b.tomato)) docs.save('tickets', t.id, { ...t, ...(status && { tomState: status }), ...(b.tomato && { tom: String(b.tomato).slice(0, 60) }) });
      if (moved || b.message) { const at = Date.now(); docs.save('messages', 'tom-' + at + crypto.randomBytes(3).toString('hex'), { who: 'Tomato', src: 'Tomato', time: clock(new Date(at)), text: String(b.message || `${t.title} moved to ${status}.`).slice(0, 2000), fb: t.id, tags: t.tags || [], order: at }); }
      return true;
    },
  };
}
