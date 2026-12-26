// Reads frames and comments from Figma's REST API with one team token. Never writes to Figma.
import { Problem } from './db.js';

export const figmaRef = (url) => {
  const f = String(url || '').match(/^https:\/\/(?:www\.)?figma\.com\/(?:design|file)\/([0-9a-zA-Z]{10,128})(?:\/branch\/([0-9a-zA-Z]{10,128}))?/), n = String(url || '').match(/[?&]node-id=(\d+)(?:-|:|%3A)(\d+)/i);
  return f && n ? { key: f[2] || f[1], node: `${n[1]}:${n[2]}` } : null;
};

export function figma(cfg, db, savePicture) {
  if (!cfg.figmaToken) return null;
  const { docs, firstTime } = db, running = new Map();
  const get = async (p) => {
    const r = await fetch(cfg.figmaApi + p, { headers: { 'X-Figma-Token': cfg.figmaToken }, signal: AbortSignal.timeout(45000) }).catch(() => null);
    if (!r) throw new Problem(502, 'Figma didn’t answer. Try again in a moment.');
    if (r.status === 403 || r.status === 404) throw new Problem(400, 'Basil’s Figma account can’t open that file. Share the file with it, then try again.');
    if (r.status === 429) throw new Problem(503, 'Figma is asking for a short pause. Try again in a minute.');
    if (!r.ok) throw new Problem(502, 'Figma couldn’t do that. Try again in a moment.');
    return r.json();
  };
  const boxes = async (key, ids) => {
    const out = {}, want = [...new Set(ids.filter(Boolean))];
    for (let i = 0; i < want.length; i += 80) {
      const d = await get(`/v1/files/${key}/nodes?ids=${encodeURIComponent(want.slice(i, i + 80).join(','))}&depth=1`);
      for (const [id, n] of Object.entries(d.nodes || {})) if (n?.document?.absoluteBoundingBox) out[id] = n.document.absoluteBoundingBox;
    }
    return out;
  };
  // Where a comment sits on the canvas. It is pinned either to a layer or straight to the page.
  const point = (c, box) => {
    const m = c.client_meta; if (!m) return null;
    const id = m.node_id, o = m.node_offset;
    if (id && o) return box[id] ? { x: box[id].x + o.x, y: box[id].y + o.y } : null;
    return typeof m.x === 'number' ? { x: m.x, y: m.y } : null;
  };
  const inside = (p, b) => p && b && p.x >= b.x - 1 && p.y >= b.y - 1 && p.x <= b.x + b.width + 1 && p.y <= b.y + b.height + 1;
  const shape = (c, p, b) => ({ id: c.id, re: c.parent_id || '', who: c.user?.handle || 'Someone in Figma', text: String(c.message || ''), at: c.created_at, ...(p && b && { x: pct((p.x - b.x) / b.width), y: pct((p.y - b.y) / b.height) }) });
  const pct = (v) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 100;

  async function onFrame(key, node, comments, box) {
    const roots = comments.filter((c) => !c.parent_id && inside(point(c, box), box[node])), ids = new Set(roots.map((c) => c.id));
    return [...roots.map((c) => shape(c, point(c, box), box[node])), ...comments.filter((c) => ids.has(c.parent_id)).map((c) => shape(c))];
  }
  return {
    async capture({ key, node, picture = true, comments = true }) {
      if (!/^[0-9a-zA-Z]{10,128}$/.test(key || '') || !/^\d+:\d+$/.test(node || '')) throw new Problem(400, 'That isn’t a link to a Figma frame.');
      const list = comments ? (await get(`/v1/files/${key}/comments`)).comments || [] : [];
      const box = await boxes(key, [node, ...list.map((c) => c.client_meta?.node_id)]), b = box[node], out = { comments: [] };
      if (!b) throw new Problem(400, 'That frame isn’t in the file any more.');
      if (picture) {
        const scale = Math.min(2, Math.max(0.25, 8000 / Math.max(b.width, b.height)));
        const d = await get(`/v1/images/${key}?ids=${encodeURIComponent(node)}&format=png&scale=${scale.toFixed(2)}`), url = d.images?.[node];
        const r = url && (/^https:\/\//.test(url) || url.startsWith(cfg.figmaApi)) && (await fetch(url, { signal: AbortSignal.timeout(60000) }).catch(() => null));
        if (!r?.ok) throw new Problem(502, 'Figma couldn’t make a picture of that frame. Try again.');
        Object.assign(out, { img: savePicture(Buffer.from(await r.arrayBuffer())), w: Math.round(b.width), h: Math.round(b.height) });
      }
      out.comments = await onFrame(key, node, list, box);
      out.comments.forEach((c) => firstTime('figma:' + c.id));
      return out;
    },
    // Brings new comments in one file onto the rounds that show it. Others land in the inbox.
    sync(key) {
      if (running.has(key)) return running.get(key);
      const job = (async () => {
        const rounds = docs.all('rounds').map((r) => ({ r, ref: figmaRef(r.figma) })).filter((x) => x.ref?.key === key);
        const { comments = [] } = await get(`/v1/files/${key}/comments`), start = firstTime('figma-file:' + key);
        const fresh = comments.filter((c) => !db.q('SELECT 1 FROM seen WHERE key = ?').get('figma:' + c.id));
        if (!fresh.length) return 0;
        const roots = new Map(comments.filter((c) => !c.parent_id).map((c) => [c.id, c]));
        const box = await boxes(key, [...rounds.map((x) => x.ref.node), ...fresh.map((c) => (roots.get(c.parent_id) || c).client_meta?.node_id)]);
        let added = 0;
        for (const c of fresh.sort((a, z) => (a.created_at < z.created_at ? -1 : 1))) {
          firstTime('figma:' + c.id);
          const root = roots.get(c.parent_id) || c, p = point(root, box);
          const on = rounds.filter((x) => inside(p, box[x.ref.node])).sort((a, z) => (a.r.at < z.r.at ? -1 : 1));
          const hit = on.filter((x) => x.r.at <= c.created_at).pop() || on[0];
          if (hit) {
            const { r, ref } = hit, id = `fig-${r.id}-${c.id}`;
            if (docs.all('feedback').some((f) => f.id === id || (f.t === r.t && f.src === 'Figma' && f.id.endsWith('-' + c.id)))) continue;
            const s = shape(c, c.parent_id ? null : p, box[ref.node]);
            docs.save('feedback', id, { t: r.t, r: r.id, who: s.who, src: 'Figma', text: s.text, at: s.at, ok: null, did: '', ...(s.x != null && { x: s.x, y: s.y }), ...(s.re && { re: `fig-${r.id}-${s.re}` }) });
            added++;
          } else if (!start && !c.parent_id && !c.resolved_at) {
            docs.save('messages', 'fig-' + c.id, { who: c.user?.handle || 'Someone in Figma', src: 'Figma', time: '', text: String(c.message || ''), order: Date.parse(c.created_at) || Date.now() });
            added++;
          }
        }
        return added;
      })().finally(() => running.delete(key));
      running.set(key, job);
      return job;
    },
    // Files worth checking: the ones shown on tickets that aren't handed off yet.
    files() {
      const open = new Set(docs.all('tickets').filter((t) => t.stage !== 'done').map((t) => t.id));
      return [...new Set(docs.all('rounds').filter((r) => open.has(r.t)).map((r) => figmaRef(r.figma)?.key).filter(Boolean))];
    },
  };
}
