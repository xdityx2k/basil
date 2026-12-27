// Everything that can be done to the things on a board. All of it can be undone.
import type { End, Item, Note } from '../../../../shared/model.ts';
import { change, itemsOn, makeItem, onBoard, undo, type Step } from '../../data/board.ts';
import { newId } from '../../data/work.ts';
import { toast } from '../../nav.ts';
import { around, type Spot } from './camera.ts';
import { boxes, boxesOf, choose, desk, isItem, isLocked, itemOf, setDesk, thingKind, thingOf } from './desk.ts';
import { shifted } from './lines.ts';

export function add(item: Parameters<typeof makeItem>[1]) {
  const { board } = desk();
  const made = makeItem(board, item);
  change([{ board, id: made.id, from: null, to: made }]);
  return made;
}
/** Changes things. Locked ones stay as they are, unless it is the lock itself that changes. */
export function edit(ids: string[], next: (id: string) => object, joined?: boolean) {
  const { board } = desk();
  const steps = ids.flatMap((id): Step[] => {
    const from = thingOf(id);
    const change = from && next(id);
    if (!change || (isLocked(id) && !('lock' in change))) return [];
    return [{ board, id, from, to: { ...from, ...change } }];
  });
  change(steps, joined);
}
/** Moves things by some distance. Connectors that hold on to something stay with it. */
export function moveBy(ids: string[], by: Spot, { z, joined }: { z?: (id: string) => number; joined?: boolean } = {}) {
  const at = new Map(boxes().map((b) => [b.id, b]));
  const next = (id: string) => {
    const t = thingOf(id)!;
    if (isItem(t) && t.kind === 'line') return { from: shifted(t.from!, true, by), to: shifted(t.to!, true, by) };
    const b = at.get(id)!;
    return {
      x: Math.round(b.x + by.x),
      y: Math.round(b.y + by.y),
      ...(z && isItem(t) && t.kind !== 'section' && { z: z(id) }),
    };
  };
  edit(
    ids.filter((id) => at.has(id)),
    next,
    joined,
  );
}
export function remove(ids: string[]) {
  const { board } = desk();
  const gone = new Set(ids.filter((id) => !isLocked(id)));
  for (const i of itemsOn(board)) {
    // A connector goes away with whatever it holds on to, and answers go away with their comment.
    if (i.kind === 'line' && [i.from?.i, i.to?.i].some((e) => e && gone.has(e))) gone.add(i.id);
    if (i.re && gone.has(i.re)) gone.add(i.id);
  }
  change(
    [...gone].flatMap((id): Step[] => {
      const from = thingOf(id);
      return from ? [{ board, id, from, to: null }] : [];
    }),
  );
  setDesk({ chosen: [], editing: '', menu: null });
  return gone.size;
}
export function removeAndSay(ids: string[]) {
  const n = remove(ids);
  if (n) toast(n > 1 ? `${n} things deleted` : 'Deleted', 'Undo', undo);
}

/* Copies */
/** The same things under new ids. Connectors between them hold on to the new ones, and let go of anything left behind. */
function renamed<T extends Item | Note>(things: T[]): { was: string; now: T }[] {
  const ids = new Map(things.map((t) => [t.id, newId(t.id[0]!)]));
  const groups = new Map<string, string>();
  const at = new Map(boxes().map((b) => [b.id, b]));
  const end = (e: End): End => {
    const b = at.get(e.i ?? '');
    if (!e.i || (!ids.has(e.i) && !b)) return e;
    return ids.has(e.i) ? { ...e, i: ids.get(e.i) } : { x: b!.x + b!.w / 2, y: b!.y + b!.h / 2 };
  };
  const groupOf = (g: string) => groups.get(g) ?? groups.set(g, newId('g')).get(g);
  return things.map((t) => ({
    was: t.id,
    now: {
      ...t,
      id: ids.get(t.id)!,
      ...(isItem(t) && t.g && { g: groupOf(t.g) }),
      ...(isItem(t) && t.kind === 'line' && { from: end(t.from!), to: end(t.to!) }),
    },
  }));
}
/** Copies items, a little to the side, and returns the new ids. Pages stay as they are. */
export function copy(ids: string[], by: Spot = { x: 28, y: 28 }) {
  const { board } = desk();
  const items = ids.map(itemOf).filter((t) => !!t);
  const steps = renamed(items).map(({ now: i }, k): Step => {
    const next = i.kind === 'line' ? { from: shifted(i.from!, true, by), to: shifted(i.to!, true, by) } : { x: i.x + by.x, y: i.y + by.y };
    const made = makeItem(board, { ...i, ...next, lock: false });
    return { board, id: i.id, from: null, to: { ...made, id: i.id, z: i.kind === 'section' ? 0 : made.z + k } };
  });
  change(steps);
  return steps.map((s) => s.id);
}
export const duplicate = (by?: Spot) => choose(copy(desk().chosen, by));
/** Another one next to what is chosen, as many steps away as it is large. */
export function duplicateTo({ x, y }: Spot) {
  const all = around(boxesOf(desk().chosen));
  duplicate({ x: Math.round(x * (all.w + 24)), y: Math.round(y * (all.h + 24)) });
}
export function moveToBoard(ids: string[], other: string) {
  const { board } = desk();
  const things = ids.map(thingOf).filter((t) => !!t);
  change(
    renamed(things).flatMap(({ was, now }): Step[] => {
      const { b: _, ...rest } = now;
      return [
        { board, id: was, from: thingOf(was)!, to: null },
        { board: other, id: now.id, from: null, to: { ...rest, ...onBoard(other) } as Item | Note },
      ];
    }),
  );
  setDesk({ chosen: [] });
}

/* What is chosen */
export function group() {
  const { chosen } = desk();
  const g = newId('g');
  if (chosen.length > 1) edit(chosen, () => ({ g }));
}
export const ungroup = () => edit(desk().chosen, () => ({ g: '' }));
export function toggleLock() {
  const { chosen } = desk();
  const lock = !chosen.every(isLocked);
  edit(chosen, () => ({ lock }));
  toast(lock ? 'Locked in place' : 'Unlocked', 'Undo', undo);
}
export type Layer = 'front' | 'back' | 'forward' | 'backward';
/** Moves things over or under the others. Sections always stay under everything. */
export function restack(to: Layer) {
  const { chosen, board } = desk();
  const all = itemsOn(board)
    .filter((i) => i.kind !== 'section' && i.kind !== 'comment')
    .toSorted((a, b) => a.z - b.z)
    .map((i) => i.id);
  const mine = all.filter((id) => chosen.includes(id));
  if (!mine.length) return;
  const others = all.filter((id) => !chosen.includes(id));
  // How many of the others end up under them.
  const under = all.slice(0, all.indexOf(to === 'forward' ? mine.at(-1)! : mine[0]!)).filter((id) => !chosen.includes(id)).length;
  const at = { front: others.length, back: 0, forward: Math.min(others.length, under + 1), backward: Math.max(0, under - 1) }[to];
  const order = [...others.slice(0, at), ...mine, ...others.slice(at)];
  const moved = order.filter((id, i) => itemOf(id)!.z !== i + 1);
  edit(moved, (id) => ({ z: order.indexOf(id) + 1 }));
}
export const clearText = () => edit(desk().chosen, () => ({ text: '' }));
export function toggleMark(mark: 'b' | 'i' | 'u') {
  const { chosen } = desk();
  const has = chosen.every((id) => itemOf(id)?.mark?.includes(mark));
  edit(chosen, (id) => {
    const rest = (itemOf(id)?.mark ?? '').replace(mark, '');
    return { mark: has ? rest : rest + mark };
  });
}
export type Line = 'left' | 'middle' | 'right' | 'top' | 'centre' | 'bottom';
/** Lines things up with each other. */
export function lineUp(to: Line) {
  const all = boxesOf(desk().chosen).filter((b) => b.kind !== 'line');
  if (all.length < 2) return;
  const whole = around(all);
  const at = new Map(all.map((b) => [b.id, b]));
  edit([...at.keys()], (id) => {
    const b = at.get(id)!;
    const x = { left: whole.x, middle: whole.x + (whole.w - b.w) / 2, right: whole.x + whole.w - b.w }[to as 'left'];
    const y = { top: whole.y, centre: whole.y + (whole.h - b.h) / 2, bottom: whole.y + whole.h - b.h }[to as 'top'];
    return { x: Math.round(x ?? b.x), y: Math.round(y ?? b.y) };
  });
}
/** Puts things in rows with the same space between them. */
export function tidyUp() {
  const all = boxesOf(desk().chosen).filter((b) => b.kind !== 'line');
  if (all.length < 2) return;
  const { x: left, y: top } = around(all);
  const across = Math.ceil(Math.sqrt(all.length));
  const [w, h] = [Math.max(...all.map((b) => b.w)) + 24, Math.max(...all.map((b) => b.h)) + 24];
  const order = all.toSorted((a, b) => Math.round((a.y - b.y) / (h / 2)) || a.x - b.x).map((b) => b.id);
  edit(order, (id) => {
    const i = order.indexOf(id);
    return { x: Math.round(left + (i % across) * w), y: Math.round(top + Math.floor(i / across) * h) };
  });
}
/** The next thing in reading order, or the nearest one in a direction. */
export function chooseNext(step: 1 | -1) {
  const order = boxes()
    .filter((b) => b.kind !== 'line')
    .toSorted((a, b) => a.y - b.y || a.x - b.x);
  if (!order.length) return;
  const at = order.findIndex((b) => b.id === desk().chosen[0]);
  choose([order.at((at + step + (at < 0 && step < 0 ? 1 : 0)) % order.length)!.id]);
}
export function chooseTowards({ x, y }: Spot) {
  const [from] = boxesOf(desk().chosen);
  if (!from) return;
  const middle = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const start = middle(from);
  const near = boxes().flatMap((b) => {
    const [dx, dy] = [middle(b).x - start.x, middle(b).y - start.y];
    const ahead = dx * x + dy * y;
    const aside = Math.abs(dx * y) + Math.abs(dy * x);
    return b.kind === 'line' || b.id === from.id || ahead <= 1 || aside > ahead * 1.5 ? [] : { id: b.id, far: ahead + aside * 2 };
  });
  const [nearest] = near.toSorted((a, b) => a.far - b.far);
  if (nearest) choose([nearest.id]);
}
const WRITTEN = ['note', 'text', 'shape', 'section'];
/** Opens something for writing. */
export function writeOn(id: string) {
  if (!isLocked(id) && WRITTEN.includes(thingKind(id) ?? '')) setDesk({ chosen: [id], editing: id, menu: null });
}
