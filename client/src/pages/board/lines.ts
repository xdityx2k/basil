// Connectors. An end that holds on to something leaves from the side that faces the other end, and follows when it moves.
import type { End, Item, RouteId } from '../../../../shared/model.ts';
import { itemsOn } from '../../data/board.ts';
import type { Box, Spot } from './camera.ts';
import { boxes, desk } from './desk.ts';

type Boxes = Map<string, Box>;
interface Point extends Spot {
  /** Which way the line leaves here. */
  out: Spot;
}
export type LineLook = Pick<Item, 'route' | 'tips' | 'thick'>;
export const LINE_THICK = [2, 3, 5, 9];
const SPACE = 6;
export const middleOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const n = (v: number) => v.toFixed(1);
const at = (p: Spot) => `${n(p.x)} ${n(p.y)}`;

/** Where an end is. `other` is roughly where the line goes to. */
function pointAt(end: End, held: Box | undefined, other: Spot): Point {
  if (!held) {
    const across = Math.abs(other.x - end.x) > Math.abs(other.y - end.y);
    return { x: end.x, y: end.y, out: across ? { x: Math.sign(other.x - end.x), y: 0 } : { x: 0, y: Math.sign(other.y - end.y) } };
  }
  const m = middleOf(held);
  const [dx, dy] = [other.x - m.x, other.y - m.y];
  if (Math.abs(dx) * held.h > Math.abs(dy) * held.w) {
    const side = Math.sign(dx) || 1;
    return { x: m.x + side * (held.w / 2 + SPACE), y: m.y, out: { x: side, y: 0 } };
  }
  const side = Math.sign(dy) || 1;
  return { x: m.x, y: m.y + side * (held.h / 2 + SPACE), out: { x: 0, y: side } };
}
export function endsOf(from: End, to: End, all: Boxes) {
  const [heldA, heldB] = [all.get(from.i ?? ''), all.get(to.i ?? '')];
  const a = pointAt(from, heldA, heldB ? middleOf(heldB) : to);
  return [a, pointAt(to, heldB, heldA ? middleOf(heldA) : from)] as const;
}

const ROUTE: Record<RouteId, (a: Point, b: Point) => string> = {
  straight: (_, b) => `L${at(b)}`,
  curve(a, b) {
    const bend = Math.min(160, Math.hypot(b.x - a.x, b.y - a.y) * 0.42);
    const pull = (p: Point) => ({ x: p.x + p.out.x * bend, y: p.y + p.out.y * bend });
    return `C${at(pull(a))} ${at(pull(b))} ${at(b)}`;
  },
  elbow(a, b) {
    const [across, down] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    if (a.out.x && b.out.x) return `H${n(across)}V${n(b.y)}H${n(b.x)}`;
    if (a.out.y && b.out.y) return `V${n(down)}H${n(b.x)}V${n(b.y)}`;
    return a.out.x ? `H${n(b.x)}V${n(b.y)}` : `V${n(b.y)}H${n(b.x)}`;
  },
};
/** The tip of an arrow, as two short strokes back along the way it arrives. */
function tipAt(p: Point, from: Spot, long: number) {
  const far = Math.hypot(from.x - p.x, from.y - p.y) || 1;
  const back = { x: (from.x - p.x) / far, y: (from.y - p.y) / far };
  const stroke = (s: number) =>
    `M${n(p.x + back.x * long + back.y * long * 0.6 * s)} ${n(p.y + back.y * long - back.x * long * 0.6 * s)}L${at(p)}`;
  return stroke(1) + stroke(-1);
}
export function pathOf(from: End, to: End, all: Boxes, { route = 'curve', tips = 1, thick = 3 }: LineLook = {}) {
  const [a, b] = endsOf(from, to, all);
  const long = 7 + thick * 2;
  // A straight line arrives from the other end. The others arrive straight out of the side.
  const comesFrom = (p: Point, other: Point) => (route === 'straight' ? other : { x: p.x + p.out.x, y: p.y + p.out.y });
  return [`M${at(a)}${ROUTE[route](a, b)}`, tips > 0 && tipAt(b, comesFrom(b, a), long), tips > 1 && tipAt(a, comesFrom(a, b), long)]
    .filter(Boolean)
    .join('');
}

/** Draws connectors again. While things are being moved, `places` says where they are before any of it is saved. */
export function drawLines(places: Boxes = new Map(boxes().map((b) => [b.id, b])), goes?: Set<string>, by: Spot = { x: 0, y: 0 }) {
  for (const l of itemsOn(desk().board)) {
    if (l.kind !== 'line') continue;
    const touched = !goes || goes.has(l.id) || goes.has(l.from?.i ?? '') || goes.has(l.to?.i ?? '');
    if (!touched) continue;
    const path = pathOf(shifted(l.from!, goes?.has(l.id), by), shifted(l.to!, goes?.has(l.id), by), places, l);
    document.querySelectorAll(`.world [data-line="${CSS.escape(l.id)}"]`).forEach((p) => p.setAttribute('d', path));
  }
}
/** An end that holds on to something stays with it. */
export const shifted = (e: End, goes: boolean | undefined, by: Spot): End => (goes && !e.i ? { ...e, x: e.x + by.x, y: e.y + by.y } : e);
/** The room a connector takes up, for choosing and for showing everything. */
export function boxOfLine(line: Item, find: (id: string) => Box | undefined): Box {
  const ends = [line.from, line.to].map((e) => {
    const held = find(e?.i ?? '');
    return held ? middleOf(held) : { x: e?.x ?? 0, y: e?.y ?? 0 };
  });
  const [x, y] = [Math.min(ends[0]!.x, ends[1]!.x), Math.min(ends[0]!.y, ends[1]!.y)];
  return { x, y, w: Math.abs(ends[0]!.x - ends[1]!.x), h: Math.abs(ends[0]!.y - ends[1]!.y) };
}
