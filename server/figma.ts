// Reads frames and comments from Figma's REST API with one team token. Never writes to Figma.
import { figmaRef, type Capture, type FigmaComment, type FigmaRef } from '../shared/model.ts';
import type { Config } from './config.ts';
import { Problem, type Db } from './db.ts';
import type { Store } from './docs.ts';

interface Point {
  x: number;
  y: number;
}
interface Box extends Point {
  width: number;
  height: number;
}
type Boxes = Record<string, Box | undefined>;
interface RawComment {
  id: string;
  parent_id?: string;
  message?: string;
  created_at: string;
  resolved_at?: string | null;
  user?: { handle?: string };
  client_meta?: { x?: number; y?: number; node_id?: string; node_offset?: Point } | null;
}

/** Where a comment sits on the canvas. It is pinned either to a layer or straight to the page. */
function pointOf(c: RawComment, boxes: Boxes): Point | null {
  const m = c.client_meta;
  if (!m) return null;
  if (m.node_id && m.node_offset) {
    const box = boxes[m.node_id];
    return box ? { x: box.x + m.node_offset.x, y: box.y + m.node_offset.y } : null;
  }
  return typeof m.x === 'number' && typeof m.y === 'number' ? { x: m.x, y: m.y } : null;
}
const inside = (p: Point | null, b?: Box) =>
  !!p && !!b && p.x >= b.x - 1 && p.y >= b.y - 1 && p.x <= b.x + b.width + 1 && p.y <= b.y + b.height + 1;
const percent = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 100;
function simple(c: RawComment, p?: Point | null, b?: Box): FigmaComment {
  const at = p && b ? { x: percent((p.x - b.x) / b.width), y: percent((p.y - b.y) / b.height) } : {};
  return {
    id: c.id,
    re: c.parent_id || '',
    who: c.user?.handle || 'Someone in Figma',
    text: String(c.message || ''),
    at: c.created_at,
    ...at,
  };
}

export type Figma = NonNullable<ReturnType<typeof figma>>;
export function figma(cfg: Config, db: Db, store: Store, savePicture: (b: Buffer) => Promise<string>) {
  if (!cfg.figmaToken) return null;
  const running = new Map<string, Promise<number>>();

  async function get(path: string): Promise<any> {
    const r = await fetch(cfg.figmaApi + path, { headers: { 'X-Figma-Token': cfg.figmaToken }, signal: AbortSignal.timeout(45_000) }).catch(
      () => null,
    );
    if (!r) throw new Problem(502, 'Figma didn’t answer. Try again in a moment.');
    if (r.status === 403 || r.status === 404)
      throw new Problem(400, 'Basil’s Figma account can’t open that file. Share the file with it, then try again.');
    if (r.status === 429) throw new Problem(503, 'Figma is asking for a short pause. Try again in a minute.');
    if (!r.ok) throw new Problem(502, 'Figma couldn’t do that. Try again in a moment.');
    return r.json();
  }
  const commentsIn = async (key: string): Promise<RawComment[]> => (await get(`/v1/files/${key}/comments`)).comments ?? [];
  async function boxesOf(key: string, ids: (string | undefined)[]) {
    const out: Boxes = {};
    const want = [...new Set(ids.filter(Boolean))];
    for (let i = 0; i < want.length; i += 80) {
      const d = await get(`/v1/files/${key}/nodes?ids=${encodeURIComponent(want.slice(i, i + 80).join(','))}&depth=1`);
      for (const [id, n] of Object.entries<{ document?: { absoluteBoundingBox?: Box } } | null>(d.nodes ?? {}))
        out[id] = n?.document?.absoluteBoundingBox;
    }
    return out;
  }
  async function pictureOf(key: string, node: string, b: Box) {
    const scale = Math.min(2, Math.max(0.25, 8000 / Math.max(b.width, b.height)));
    const d = await get(`/v1/images/${key}?ids=${encodeURIComponent(node)}&format=png&scale=${scale.toFixed(2)}`);
    const url: string = d.images?.[node] ?? '';
    const r =
      url.startsWith('https://') || url.startsWith(cfg.figmaApi)
        ? await fetch(url, { signal: AbortSignal.timeout(60_000) }).catch(() => null)
        : null;
    if (!r?.ok) throw new Problem(502, 'Figma couldn’t make a picture of that frame. Try again.');
    return savePicture(Buffer.from(await r.arrayBuffer()));
  }

  async function syncFile(key: string) {
    const rounds = (await store.all('rounds'))
      .map((r) => ({ r, ref: figmaRef(r.figma) }))
      .filter((x): x is { r: typeof x.r; ref: FigmaRef } => x.ref?.key === key);
    const comments = await commentsIn(key);
    const known = new Set((await db.query("SELECT key FROM seen WHERE key LIKE 'figma:%'")).map((r) => r.key));
    const fresh = comments.filter((c) => !known.has(`figma:${c.id}`)).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const roots = new Map(comments.filter((c) => !c.parent_id).map((c) => [c.id, c]));
    const rootOf = (c: RawComment) => roots.get(c.parent_id ?? '') ?? c;
    const boxes = fresh.length
      ? await boxesOf(key, [...rounds.map((x) => x.ref.node), ...fresh.map((c) => rootOf(c).client_meta?.node_id)])
      : {};

    return store.change(async (w) => {
      const firstLook = await w.firstTime(`figma-file:${key}`);
      let added = 0;
      for (const c of fresh) {
        if (!(await w.firstTime(`figma:${c.id}`))) continue;
        const p = pointOf(rootOf(c), boxes);
        const on = rounds.filter((x) => inside(p, boxes[x.ref.node])).sort((a, b) => (a.r.at < b.r.at ? -1 : 1));
        // The newest round that already existed when the comment was made.
        const hit = on.filter((x) => x.r.at <= c.created_at).pop() ?? on[0];
        if (hit) {
          const { r, ref } = hit;
          const id = `fig-${r.id}-${c.id}`;
          if ((await w.all('feedback')).some((f) => f.id === id || (f.t === r.t && f.src === 'Figma' && f.id.endsWith(`-${c.id}`))))
            continue;
          const s = simple(c, c.parent_id ? null : p, boxes[ref.node]);
          await w.save('feedback', id, {
            t: r.t,
            r: r.id,
            who: s.who,
            src: 'Figma',
            text: s.text,
            at: s.at,
            ok: null,
            did: '',
            x: s.x,
            y: s.y,
            re: s.re && `fig-${r.id}-${s.re}`,
          });
          added++;
        } else if (!firstLook && !c.parent_id && !c.resolved_at) {
          await w.save('messages', `fig-${c.id}`, {
            who: c.user?.handle || 'Someone in Figma',
            src: 'Figma',
            time: '',
            text: String(c.message || ''),
            order: Date.parse(c.created_at) || Date.now(),
          });
          added++;
        }
      }
      return added;
    });
  }

  return {
    async capture({ key, node, picture, comments }: FigmaRef & { picture: boolean; comments: boolean }): Promise<Capture> {
      if (!/^[0-9a-zA-Z]{10,128}$/.test(key) || !/^\d+:\d+$/.test(node)) throw new Problem(400, 'That isn’t a link to a Figma frame.');
      const list = comments ? await commentsIn(key) : [];
      const boxes = await boxesOf(key, [node, ...list.map((c) => c.client_meta?.node_id)]);
      const frame = boxes[node];
      if (!frame) throw new Problem(400, 'That frame isn’t in the file any more.');
      const out: Capture = { comments: [] };
      if (picture) Object.assign(out, { img: await pictureOf(key, node, frame), w: Math.round(frame.width), h: Math.round(frame.height) });
      const roots = list.filter((c) => !c.parent_id && inside(pointOf(c, boxes), frame));
      const ids = new Set(roots.map((c) => c.id));
      out.comments = [
        ...roots.map((c) => simple(c, pointOf(c, boxes), frame)),
        ...list.filter((c) => ids.has(c.parent_id ?? '')).map((c) => simple(c)),
      ];
      await store.change(async (w) => {
        for (const c of out.comments) await w.firstTime(`figma:${c.id}`);
      });
      return out;
    },
    /** Brings new comments in one file onto the rounds that show it. Others land in the inbox. */
    sync(key: string) {
      const already = running.get(key);
      if (already) return already;
      const job = syncFile(key).finally(() => running.delete(key));
      running.set(key, job);
      return job;
    },
    /** Files worth checking: the ones shown on tickets that aren't handed off yet. */
    async files() {
      const open = new Set((await store.all('tickets')).filter((t) => t.stage !== 'done').map((t) => t.id));
      const keys = (await store.all('rounds')).filter((r) => open.has(r.t)).map((r) => figmaRef(r.figma)?.key);
      return [...new Set(keys.filter((k): k is string => !!k))];
    },
  };
}
