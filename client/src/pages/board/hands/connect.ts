import type { End, Item } from '../../../../../shared/model.ts';
import type { Spot } from '../camera.ts';
import { add, copy, edit } from '../commands.ts';
import { boxes, boxesOf, camera, choose, desk, elementOf, thingKind } from '../desk.ts';
import { drawLines, pathOf } from '../lines.ts';
import { wayOf, type Gesture } from './gesture.ts';

const CLICK = 12;
const HOLDS_NOTHING = ['line', 'draw', 'section'];

/** The end of a connector under the pointer. It holds on to whatever is there. */
function endAt(m: PointerEvent): End {
  const id = document
    .elementsFromPoint(m.clientX, m.clientY)
    .map((x) => x.closest<HTMLElement>('.world > [data-id]')?.dataset.id)
    .find(Boolean);
  const { x, y } = camera().toWorld(m.clientX, m.clientY);
  return { ...(id && !HOLDS_NOTHING.includes(thingKind(id) ?? '') && { i: id }), x: Math.round(x), y: Math.round(y) };
}
/** Lights up what the end would hold on to. */
function marker() {
  let held: HTMLElement | null = null;
  return (id?: string) => {
    held?.classList.remove('target');
    held = id ? elementOf(id) : null;
    held?.classList.add('target');
  };
}

/** A connector from `from` to wherever you let go. A click without a drag does `onClick` instead. */
export function connecting(e: PointerEvent, line: SVGPathElement, from = endAt(e), onClick?: () => void): Gesture {
  const all = new Map(boxes().map((b) => [b.id, b]));
  const { route } = desk();
  const mark = marker();
  let to: End | undefined;
  return {
    move(m) {
      to = endAt(m);
      if (to.i && to.i === from.i) to = { x: to.x, y: to.y };
      mark(to.i);
      line.setAttribute('d', pathOf(from, to, all, { route }));
    },
    end(keep) {
      line.setAttribute('d', '');
      mark();
      if (!keep) return;
      if (!to || Math.hypot(to.x - from.x, to.y - from.y) * camera().zoom < CLICK) return onClick?.();
      const made = add({ kind: 'line', x: 0, y: 0, w: 0, h: 0, c: 0, route, from, to });
      choose([made.id]);
    },
  };
}
export const SIDES: Record<string, Spot> = { n: { x: 0, y: -1 }, e: { x: 1, y: 0 }, s: { x: 0, y: 1 }, w: { x: -1, y: 0 } };
/** From one of the dots beside a thing: drag to connect it, or click for another one like it, already connected. */
export function fromDot(e: PointerEvent, line: SVGPathElement, id: string, side: string): Gesture {
  const { x, y } = camera().toWorld(e.clientX, e.clientY);
  return connecting(e, line, { i: id, x, y }, () => {
    const [box] = boxesOf([id]);
    const gap = 90;
    const way = SIDES[side]!;
    const [made] = copy([id], { x: way.x * (box!.w + gap), y: way.y * (box!.h + gap) });
    if (!made) return;
    edit([made], () => ({ text: '' }), true);
    add({ kind: 'line', x: 0, y: 0, w: 0, h: 0, c: 0, route: desk().route, from: { i: id, x: 0, y: 0 }, to: { i: made, x: 0, y: 0 } });
    choose([made], { editing: made });
  });
}
/** Takes one end of a connector somewhere else. */
export function reconnecting(e: PointerEvent, item: Item, which: 'from' | 'to'): Gesture {
  const mark = marker();
  const all = new Map(boxes().map((b) => [b.id, b]));
  const paths = document.querySelectorAll(`.world [data-line="${CSS.escape(item.id)}"]`);
  let end: End | undefined;
  return {
    move(m) {
      const { x, y } = wayOf(e, m);
      if (!end && Math.hypot(x, y) * camera().zoom < 2) return;
      end = endAt(m);
      const next = { ...item, [which]: end };
      mark(end.i);
      paths.forEach((p) => p.setAttribute('d', pathOf(next.from!, next.to!, all, item)));
    },
    end(keep) {
      mark();
      if (keep && end) edit([item.id], () => ({ [which]: end }));
      else drawLines();
    },
  };
}
