// Everything a mouse, pen or finger can do on a board. While something is being moved, its element is moved directly;
// the change is saved once, when it is let go.
import { NOTE_SIZE } from '../../data/board.ts';
import type { Item } from '../../../../shared/model.ts';
import { go } from '../../nav.ts';
import { add, boxes, camera, desk, edit, elementOf, setDesk, thingOf } from './desk.ts';
import { STICKERS } from './stickers.tsx';

interface Gesture {
  move(e: PointerEvent): void;
  /** `keep` is false when it was interrupted, by a second finger for example. */
  end(keep: boolean): void;
}
const STARTS = 3;
const SMALLEST = 40;
const isMade = (id: string) => 'kind' in (thingOf(id) ?? {});
const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const place = (el: HTMLElement, x: number, y: number) => (el.style.transform = `translate(${x}px, ${y}px)`);

function panning(e: PointerEvent): Gesture {
  let [x, y] = [e.clientX, e.clientY];
  return {
    move(m) {
      camera().pan(m.clientX - x, m.clientY - y);
      [x, y] = [m.clientX, m.clientY];
    },
    end() {},
  };
}

/** Stickers and pen lines that lie on something go along with it. */
function withPassengers(ids: string[]) {
  const all = boxes();
  const under = all.filter((b) => ids.includes(b.id));
  const riders = all.filter((b) => {
    const t = thingOf(b.id);
    if (ids.includes(b.id) || !t || !('kind' in t) || (t.kind !== 'sticker' && t.kind !== 'draw')) return false;
    const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
    return under.some((u) => cx > u.x && cx < u.x + u.w && cy > u.y && cy < u.y + u.h);
  });
  return [...under, ...riders];
}
function moving(e: PointerEvent, id: string, mayChange: boolean): Gesture {
  const { chosen } = desk();
  const was = chosen.includes(id);
  if (e.shiftKey) setDesk({ chosen: was ? chosen.filter((x) => x !== id) : [...chosen, id], editing: '' });
  else if (!was) setDesk({ chosen: [id], editing: '' });
  let load: { id: string; x: number; y: number; el: HTMLElement }[] = [];
  let [dx, dy] = [0, 0];
  return {
    move(m) {
      if (!mayChange) return;
      const [px, py] = [m.clientX - e.clientX, m.clientY - e.clientY];
      if (!load.length) {
        if (Math.hypot(px, py) < STARTS) return;
        load = withPassengers(desk().chosen).flatMap((b) => {
          const el = elementOf(b.id);
          return el ? [{ id: b.id, x: b.x, y: b.y, el }] : [];
        });
      }
      [dx, dy] = [px / camera().zoom, py / camera().zoom];
      for (const l of load) place(l.el, l.x + dx, l.y + dy);
    },
    end(keep) {
      if (!load.length) {
        // A click on something that was already chosen opens it for writing.
        if (keep && was && !e.shiftKey && desk().chosen.length === 1) open(id, mayChange);
        return;
      }
      if (!keep || (!dx && !dy)) return load.forEach((l) => place(l.el, l.x, l.y));
      const zs = load.map((l) => thingOf(l.id)).map((t) => (t && 'kind' in t ? t.z : 0));
      const all = boxes().map((b) => thingOf(b.id));
      const top = Math.max(0, ...all.map((t) => (t && 'kind' in t ? t.z : 0)));
      const order = zs.toSorted((a, b) => a - b);
      const at = new Map(load.map((l, i) => [l.id, { l, z: top + 1 + order.indexOf(zs[i]!) }]));
      edit([...at.keys()], (k) => {
        const { l, z } = at.get(k)!;
        return { x: Math.round(l.x + dx), y: Math.round(l.y + dy), ...(isMade(k) && { z }) };
      });
    },
  };
}
export function open(id: string, mayChange: boolean) {
  const t = thingOf(id);
  if (!t) return;
  if (!('kind' in t)) go(`notes/${id}`);
  else if (mayChange && (t.kind === 'note' || t.kind === 'text')) setDesk({ chosen: [id], editing: id });
}

function resizing(e: PointerEvent, id: string): Gesture {
  const item = thingOf(id) as Item;
  const el = elementOf(id)!;
  const [w, h] = [el.offsetWidth, el.offsetHeight];
  let size = { w, h };
  const show = (s: typeof size) => {
    el.style.width = `${s.w}px`;
    el.style[item.kind === 'note' ? 'minHeight' : 'height'] = item.kind === 'text' ? '' : `${s.h}px`;
  };
  return {
    move(m) {
      const [dx, dy] = [(m.clientX - e.clientX) / camera().zoom, (m.clientY - e.clientY) / camera().zoom];
      const wide = Math.max(SMALLEST, Math.round(w + dx));
      if (item.kind === 'note') size = { w: Math.max(120, wide), h: Math.max(80, Math.round(h + dy)) };
      else if (item.kind === 'text') size = { w: Math.max(80, wide), h: 0 };
      else {
        const scale = Math.max(SMALLEST / Math.max(w, h), (w + dx) / w, (h + dy) / h);
        size = { w: Math.round(w * scale), h: Math.round(h * scale) };
      }
      show(size);
    },
    end(keep) {
      if (keep && (size.w !== w || size.h !== h)) edit([id], () => size);
      else show({ w, h });
    },
  };
}

function choosing(e: PointerEvent, frame: HTMLElement): Gesture {
  const before = e.shiftKey ? desk().chosen : [];
  setDesk({ chosen: before, editing: '' });
  const { left, top } = frame.parentElement!.getBoundingClientRect();
  const things = [...document.querySelectorAll<HTMLElement>('.world > [data-id]')].map((el) => ({
    id: el.dataset.id!,
    at: el.getBoundingClientRect(),
  }));
  return {
    move(m) {
      const box = new DOMRect(
        Math.min(e.clientX, m.clientX),
        Math.min(e.clientY, m.clientY),
        Math.abs(m.clientX - e.clientX),
        Math.abs(m.clientY - e.clientY),
      );
      frame.style.cssText = `display:block;left:${box.x - left}px;top:${box.y - top}px;width:${box.width}px;height:${box.height}px`;
      const chosen = [...new Set([...before, ...things.filter((t) => overlaps(t.at, box)).map((t) => t.id)])];
      if (chosen.join() !== desk().chosen.join()) setDesk({ chosen });
    },
    end() {
      frame.style.display = 'none';
    },
  };
}

const EDGE = 5;
export const curve = (points: { x: number; y: number }[]) => {
  const [first, ...rest] = points;
  if (!first) return '';
  if (!rest.length) return `M${first.x} ${first.y}h.01`;
  // Each point bends the line, and the line passes halfway between two points, which takes out the shake of a hand.
  const bends = rest.slice(0, -1).map((p, i) => `Q${p.x} ${p.y} ${(p.x + rest[i + 1]!.x) / 2} ${(p.y + rest[i + 1]!.y) / 2}`);
  const last = rest.at(-1)!;
  return `M${first.x} ${first.y}${bends.join('')}L${last.x} ${last.y}`;
};
function drawing(e: PointerEvent, line: SVGPathElement): Gesture {
  const points = [camera().toWorld(e.clientX, e.clientY)];
  const show = () => line.setAttribute('d', curve(points));
  show();
  return {
    move(m) {
      for (const c of m.getCoalescedEvents?.() ?? [m]) {
        const p = camera().toWorld(c.clientX, c.clientY);
        const last = points.at(-1)!;
        if (Math.hypot(p.x - last.x, p.y - last.y) * camera().zoom > 2) points.push(p);
      }
      show();
    },
    end(keep) {
      line.setAttribute('d', '');
      if (!keep) return;
      const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
      const [x, y] = [Math.min(...xs) - EDGE, Math.min(...ys) - EDGE];
      add({
        kind: 'draw',
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(Math.max(...xs) - x + EDGE),
        h: Math.round(Math.max(...ys) - y + EDGE),
        c: desk().ink,
        pts: points.map((p) => `${(p.x - x).toFixed(1)},${(p.y - y).toFixed(1)}`).join(' '),
      });
    },
  };
}
export const readPoints = (pts = '') =>
  pts.split(' ').map((p) => {
    const [x = 0, y = 0] = p.split(',').map(Number);
    return { x, y };
  });
/** The sheet a pen line was drawn on, whatever size it has been given since. */
export const sheetOf = (points: { x: number; y: number }[]) => ({
  w: Math.max(...points.map((p) => p.x)) + EDGE,
  h: Math.max(...points.map((p) => p.y)) + EDGE,
});

/** Puts down what is in your hand, in the middle of the spot. */
export function putDown(kind: 'note' | 'text' | 'sticker', x: number, y: number) {
  const { paper, sticker } = desk();
  const { w, h } = kind === 'note' ? NOTE_SIZE : kind === 'sticker' ? STICKERS[sticker]! : { w: 0, h: 0 };
  const made = add({
    kind,
    w,
    h,
    x: Math.round(x - w / 2),
    y: Math.round(y - (h || 40) / 2),
    ...(kind === 'note' && { c: paper }),
    ...(kind === 'sticker' ? { sticker } : { text: '' }),
  });
  setDesk({ tool: 'select', chosen: [made.id], editing: kind === 'sticker' ? '' : made.id });
}

interface Parts {
  surface: HTMLElement;
  frame: HTMLElement;
  line: SVGPathElement;
}
/** Starts listening on a board, and returns a way to stop. */
export function listen({ surface, frame, line }: Parts, mayChange: boolean) {
  const fingers = new Map<number, PointerEvent>();
  let gesture: Gesture | null = null;
  let space = false;
  let onEmpty = false;

  const begin = (e: PointerEvent): Gesture | null => {
    const target = e.target as Element;
    const id = target.closest<HTMLElement>('[data-id]')?.dataset.id;
    const { tool } = desk();
    if (e.button === 1 || space || tool === 'hand') return panning(e);
    if (e.button) return null;
    const spot = camera().toWorld(e.clientX, e.clientY);
    if (mayChange && tool === 'pen') return drawing(e, line);
    if (mayChange && tool !== 'select') {
      putDown(tool as 'note', spot.x, spot.y);
      return null;
    }
    if (mayChange && id && target.closest('[data-grip]')) return resizing(e, id);
    if (id) return moving(e, id, mayChange);
    return e.pointerType === 'touch' || !mayChange ? (setDesk({ chosen: [], editing: '' }), panning(e)) : choosing(e, frame);
  };
  const finish = (keep: boolean) => {
    gesture?.end(keep);
    gesture = null;
    surface.classList.remove('busy');
  };
  const spread = () => {
    const [a, b] = [...fingers.values()] as [PointerEvent, PointerEvent];
    return {
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
      far: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  };

  const onDown = (e: PointerEvent) => {
    if ((e.target as Element).closest('textarea, .chosen-bar')) return;
    e.preventDefault();
    // Leaving a text box is what saves it.
    (document.activeElement as HTMLElement | null)?.blur();
    onEmpty = !(e.target as Element).closest('[data-id]');
    fingers.set(e.pointerId, e);
    surface.setPointerCapture(e.pointerId);
    if (fingers.size > 1) return finish(false);
    gesture = begin(e);
  };
  const onMove = (e: PointerEvent) => {
    if (!fingers.has(e.pointerId)) return;
    if (fingers.size === 2) {
      const from = spread();
      fingers.set(e.pointerId, e);
      const to = spread();
      camera().pan(to.x - from.x, to.y - from.y);
      camera().zoomBy(to.far / from.far, to.x, to.y);
      return;
    }
    fingers.set(e.pointerId, e);
    surface.classList.add('busy');
    gesture?.move(e);
  };
  const onUp = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    finish(e.type === 'pointerup');
  };
  const onDouble = (e: MouseEvent) => {
    if (!mayChange || desk().tool !== 'select' || !onEmpty) return;
    const { x, y } = camera().toWorld(e.clientX, e.clientY);
    putDown('note', x, y);
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) camera().zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 100), e.clientX, e.clientY);
    else camera().pan(e.shiftKey && !e.deltaX ? -e.deltaY : -e.deltaX, e.shiftKey && !e.deltaX ? 0 : -e.deltaY);
  };
  const onSpace = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || /^(INPUT|TEXTAREA|BUTTON)$/.test((e.target as Element).tagName)) return;
    space = e.type === 'keydown';
    surface.classList.toggle('grab', space);
  };

  const stop = new AbortController();
  const { signal } = stop;
  surface.addEventListener('pointerdown', onDown, { signal });
  // Otherwise the browser would take the cursor out of the post-it that was just put down.
  surface.addEventListener('mousedown', (e) => !(e.target as Element).closest('textarea') && e.preventDefault(), { signal });
  surface.addEventListener('pointermove', onMove, { signal });
  surface.addEventListener('pointerup', onUp, { signal });
  surface.addEventListener('pointercancel', onUp, { signal });
  surface.addEventListener('dblclick', onDouble, { signal });
  surface.addEventListener('wheel', onWheel, { signal, passive: false });
  addEventListener('keydown', onSpace, { signal });
  addEventListener('keyup', onSpace, { signal });
  return () => stop.abort();
}
