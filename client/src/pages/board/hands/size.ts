import type { Item } from '../../../../../shared/model.ts';
import { around, type Box, type Spot } from '../camera.ts';
import { edit } from '../commands.ts';
import { boxes, boxesOf, camera, desk, elementOf, isLocked, itemOf } from '../desk.ts';
import { drawLines, middleOf } from '../lines.ts';
import { fontOf, wear } from '../looks.ts';
import { wayOf, type Gesture } from './gesture.ts';

/** A handle on the frame around what is chosen: a corner, a side, or the one that turns it. */
export const GRIPS = ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w', 'turn'] as const;
export type Grip = (typeof GRIPS)[number];
/** These can be made any shape. Everything else keeps its proportions at the corners. */
const isFree = (i: Item) => i.kind === 'shape' || i.kind === 'section';
const LEAST = 24;
const LEAST_NOTE = 72;

/** The same thing in another frame. Words of a fixed size grow along. */
function fitted(i: Item, box: Box, from: Box, to: Box, evenly: boolean): Partial<Item> {
  const [sx, sy] = [to.w / from.w, to.h / from.h];
  const place = { x: Math.round(to.x + (box.x - from.x) * sx), y: Math.round(to.y + (box.y - from.y) * sy) };
  if (i.kind === 'text')
    return evenly
      ? { ...place, w: i.w && Math.round(i.w * sx), fs: Math.max(8, Math.round(fontOf(i) * sx)) }
      : { ...place, w: Math.max(LEAST, Math.round(box.w * sx)) };
  return {
    ...place,
    w: Math.round(box.w * sx),
    h: Math.round(box.h * sy),
    ...(i.fs && evenly && { fs: Math.max(8, Math.round(i.fs * sx)) }),
  };
}
/** Pulls one side or corner of a frame. */
function pulled(from: Box, grip: Grip, by: Spot, evenly: boolean, least: number): Box {
  const [left, right, up, down] = ['w', 'e', 'n', 's'].map((side) => grip.includes(side));
  let w = Math.max(least, from.w + (right ? by.x : left ? -by.x : 0));
  let h = Math.max(least, from.h + (down ? by.y : up ? -by.y : 0));
  if (evenly) {
    const scale = Math.max(w / from.w, h / from.h, least / Math.min(from.w, from.h));
    [w, h] = [from.w * scale, from.h * scale];
  }
  return { x: left ? from.x + from.w - w : from.x, y: up ? from.y + from.h - h : from.y, w, h };
}

export function sizing(e: PointerEvent, grip: Grip): Gesture {
  const load = boxesOf(desk().chosen.filter((id) => !isLocked(id))).flatMap((box) => {
    const [item, el] = [itemOf(box.id), elementOf(box.id)];
    return item && el && item.kind !== 'line' ? { item, box, el } : [];
  });
  const from = around(load.map((l) => l.box));
  const only = load.length === 1 ? load[0]!.item : undefined;
  const least = load.some((l) => l.item.kind === 'note') ? LEAST_NOTE : LEAST;
  const places = new Map<string, Box>(boxes().map((b) => [b.id, b]));
  let next = new Map<string, Partial<Item>>();

  const show = () => {
    for (const { item, el, box } of load) {
      const now = { ...item, ...next.get(item.id) };
      wear(el, now);
      places.set(item.id, { ...box, x: now.x, y: now.y, w: now.w || el.offsetWidth, h: now.kind === 'text' ? el.offsetHeight : now.h });
    }
    drawLines(places);
  };
  const middle = middleOf(from);
  const turned = (m: PointerEvent) => {
    const angle = (p: PointerEvent) => {
      const at = camera().toWorld(p.clientX, p.clientY);
      return (Math.atan2(at.y - middle.y, at.x - middle.x) * 180) / Math.PI;
    };
    const free = (((only!.turn ?? 0) + angle(m) - angle(e) + 540) % 360) - 180;
    const near = Math.round(free / (m.shiftKey ? 15 : 90)) * (m.shiftKey ? 15 : 90);
    return { turn: Math.round(m.shiftKey || Math.abs(near - free) < 4 ? near : free) };
  };
  /** Something that is turned grows around its middle, because its corners are no longer where its frame's are. */
  const grown = (m: PointerEvent) => {
    const far = (p: PointerEvent) => {
      const at = camera().toWorld(p.clientX, p.clientY);
      return Math.hypot(at.x - middle.x, at.y - middle.y);
    };
    const scale = Math.max(least / Math.min(from.w, from.h), far(m) / Math.max(1, far(e)));
    const [w, h] = [from.w * scale, from.h * scale];
    return { x: middle.x - w / 2, y: middle.y - h / 2, w, h };
  };
  return {
    move(m) {
      if (grip === 'turn') next = new Map([[only!.id, turned(m)]]);
      else {
        const corner = grip.length === 2;
        const evenly = corner && !(only && isFree(only) && !m.shiftKey);
        const to = only?.turn ? grown(m) : pulled(from, grip, wayOf(e, m), evenly, least);
        next = new Map(load.map(({ item, box }) => [item.id, fitted(item, box, from, to, evenly || !!only?.turn)]));
      }
      show();
    },
    end(keep) {
      if (keep && next.size) return edit([...next.keys()], (id) => next.get(id)!);
      next.clear();
      show();
    },
  };
}
