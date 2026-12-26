// Connectors. An end that holds on to something leaves from the side that faces the other end, and follows when it moves.
import type { End, Item } from '../../../../shared/model.ts';
import { itemsOn } from '../../data/board.ts';
import type { Box, Spot } from './camera.ts';
import { boxes, desk } from './desk.ts';

type Boxes = Map<string, Box>;
interface Point extends Spot {
  /** Which way the line leaves here. */
  out: Spot;
}
const middleOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const SPACE = 6;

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
export function pathOf(from: End, to: End, all: Boxes) {
  const [heldA, heldB] = [all.get(from.i ?? ''), all.get(to.i ?? '')];
  const a = pointAt(from, heldA, heldB ? middleOf(heldB) : to);
  const b = pointAt(to, heldB, heldA ? middleOf(heldA) : from);
  const bend = Math.min(160, Math.hypot(b.x - a.x, b.y - a.y) * 0.42);
  const n = (v: number) => v.toFixed(1);
  // The tip of the arrow, as two short strokes back along the way it arrives.
  const [ux, uy] = [b.out.x, b.out.y];
  const tip = [1, -1].map((s) => `M${n(b.x + ux * 12 + uy * 7 * s)} ${n(b.y + uy * 12 + ux * 7 * s)}L${n(b.x)} ${n(b.y)}`).join('');
  return `M${n(a.x)} ${n(a.y)}C${n(a.x + a.out.x * bend)} ${n(a.y + a.out.y * bend)} ${n(b.x + ux * bend)} ${n(b.y + uy * bend)} ${n(b.x)} ${n(b.y)}${tip}`;
}

/** Draws every connector again. While things are being moved, `by` says how far, before any of it is saved. */
export function drawLines(moved?: Set<string>, by: Spot = { x: 0, y: 0 }) {
  const lines = itemsOn(desk().board).filter((i) => i.kind === 'line');
  if (!lines.length) return;
  const all: Boxes = new Map(boxes().map((b) => [b.id, moved?.has(b.id) ? { ...b, x: b.x + by.x, y: b.y + by.y } : b]));
  for (const l of lines) {
    const goes = moved?.has(l.id);
    const path = pathOf(shifted(l.from!, goes, by), shifted(l.to!, goes, by), all);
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
