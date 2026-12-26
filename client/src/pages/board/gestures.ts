// Everything a mouse, pen or finger can do on a board. While something is being moved, its element is moved directly;
// the change is saved once, when it is let go.
import type { End, Item } from '../../../../shared/model.ts';
import { NOTE_SIZE } from '../../data/board.ts';
import { go } from '../../nav.ts';
import { around, type Box, type Spot } from './camera.ts';
import { add, boxes, camera, desk, edit, elementOf, isItem, moveBy, setDesk, thingKind, thingOf } from './desk.ts';
import { drawLines, pathOf } from './lines.ts';
import { STICKERS } from './stickers.tsx';

interface Gesture {
  move(e: PointerEvent): void;
  /** `keep` is false when it was interrupted, by a second finger for example. */
  end(keep: boolean): void;
}
/** Elements that are only there while something is being done. */
export interface Aids {
  surface: HTMLElement;
  /** Around what is being chosen or made. */
  frame: HTMLElement;
  /** The pen line or connector being drawn. */
  line: SVGPathElement;
  /** Shown when what you move lines up with something. */
  across: HTMLElement;
  down: HTMLElement;
}
const STARTS = 3;
const SMALLEST = 40;
const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const holds = (a: DOMRect, b: DOMRect) => a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom;
const place = (el: HTMLElement, x: number, y: number) => (el.style.transform = `translate(${x}px, ${y}px)`);
const between = (a: PointerEvent, b: PointerEvent) =>
  new DOMRect(
    Math.min(a.clientX, b.clientX),
    Math.min(a.clientY, b.clientY),
    Math.abs(b.clientX - a.clientX),
    Math.abs(b.clientY - a.clientY),
  );
function showFrame(frame: HTMLElement, box: DOMRect) {
  const { left, top } = frame.parentElement!.getBoundingClientRect();
  frame.style.cssText = `display:block;left:${box.x - left}px;top:${box.y - top}px;width:${box.width}px;height:${box.height}px`;
}

/** Drags the board itself. Letting go while it moves throws it a little further. */
function panning(e: PointerEvent, onClick?: () => void): Gesture {
  camera().stop();
  let trail = [{ x: e.clientX, y: e.clientY, at: e.timeStamp }];
  let far = 0;
  return {
    move(m) {
      const last = trail.at(-1)!;
      camera().pan(m.clientX - last.x, m.clientY - last.y);
      far = Math.max(far, Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY));
      trail = [...trail.filter((t) => m.timeStamp - t.at < 90), { x: m.clientX, y: m.clientY, at: m.timeStamp }];
    },
    end(keep) {
      if (far < STARTS) return onClick?.();
      const [first, last] = [trail[0]!, trail.at(-1)!];
      const passed = last.at - first.at;
      if (keep && passed > 0 && performance.now() - last.at < 60) camera().throw((last.x - first.x) / passed, (last.y - first.y) / passed);
    },
  };
}

/** Stickers and pen lines that lie on something go along with it, and so does everything in a section. */
function withPassengers(ids: string[]) {
  const all = boxes();
  const under = all.filter((b) => ids.includes(b.id));
  const riders = all.filter((b) => {
    const kind = thingKind(b.id);
    if (ids.includes(b.id) || kind === 'section') return false;
    const light = kind === 'sticker' || kind === 'draw';
    const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
    return under.some((u) => (light || thingKind(u.id) === 'section') && cx > u.x && cx < u.x + u.w && cy > u.y && cy < u.y + u.h);
  });
  return [...under, ...riders];
}

const NEAR = 6;
/** Finds the nearest edge or middle that what you move could line up with. */
function lineUp(box: Box, others: Box[]) {
  const nearest = (at: number, size: number, start: 'x' | 'y', length: 'w' | 'h') => {
    let best = { by: 0, line: NaN, off: NEAR / camera().zoom };
    for (const o of others)
      for (const to of [o[start], o[start] + o[length] / 2, o[start] + o[length]])
        for (const from of [at, at + size / 2, at + size]) {
          const off = Math.abs(to - from);
          if (off < best.off) best = { by: to - from, line: to, off };
        }
    return best;
  };
  return { x: nearest(box.x, box.w, 'x', 'w'), y: nearest(box.y, box.h, 'y', 'h') };
}

function moving(e: PointerEvent, id: string, mayChange: boolean, { across, down }: Aids): Gesture {
  const { chosen } = desk();
  const was = chosen.includes(id);
  if (e.shiftKey) setDesk({ chosen: was ? chosen.filter((x) => x !== id) : [...chosen, id], editing: '' });
  else if (!was) setDesk({ chosen: [id], editing: '' });
  let load: { id: string; x: number; y: number; el: HTMLElement }[] = [];
  let ids = new Set<string>();
  let whole: Box | undefined;
  let others: Box[] = [];
  let by: Spot = { x: 0, y: 0 };
  const hideGuides = () => {
    across.style.display = 'none';
    down.style.display = 'none';
  };
  const start = () => {
    const taken = withPassengers(desk().chosen);
    ids = new Set(taken.map((b) => b.id));
    const solid = taken.filter((b) => thingKind(b.id) !== 'line');
    load = solid.flatMap((b) => {
      const el = elementOf(b.id);
      return el ? [{ id: b.id, x: b.x, y: b.y, el }] : [];
    });
    whole = solid.length ? around(solid) : undefined;
    const seen = camera().seen;
    others = boxes().filter(
      (b) =>
        !ids.has(b.id) &&
        !['line', 'draw', 'sticker'].includes(thingKind(b.id) ?? '') &&
        overlaps(new DOMRect(b.x, b.y, b.w, b.h), new DOMRect(seen.x, seen.y, seen.w, seen.h)),
    );
  };
  return {
    move(m) {
      if (!mayChange) return;
      const [px, py] = [m.clientX - e.clientX, m.clientY - e.clientY];
      if (!ids.size) {
        if (Math.hypot(px, py) < STARTS) return;
        start();
      }
      const { zoom, x: cx, y: cy } = camera();
      by = { x: px / zoom, y: py / zoom };
      if (whole && !m.metaKey && !m.ctrlKey) {
        const snap = lineUp({ ...whole, x: whole.x + by.x, y: whole.y + by.y }, others);
        by = { x: by.x + snap.x.by, y: by.y + snap.y.by };
        down.style.cssText = Number.isNaN(snap.x.line) ? 'display:none' : `display:block;left:${snap.x.line * zoom + cx}px`;
        across.style.cssText = Number.isNaN(snap.y.line) ? 'display:none' : `display:block;top:${snap.y.line * zoom + cy}px`;
      } else hideGuides();
      for (const l of load) place(l.el, l.x + by.x, l.y + by.y);
      drawLines(ids, by);
    },
    end(keep) {
      hideGuides();
      if (!ids.size) {
        // A click on something that was already chosen opens it for writing.
        if (keep && was && !e.shiftKey && desk().chosen.length === 1) open(id, mayChange);
        return;
      }
      if (!keep || (!by.x && !by.y)) {
        load.forEach((l) => place(l.el, l.x, l.y));
        return drawLines();
      }
      const depth = (k: string) => {
        const t = thingOf(k);
        return t && isItem(t) ? t.z : 0;
      };
      const top = Math.max(0, ...boxes().map((b) => depth(b.id)));
      const order = [...ids].sort((a, b) => depth(a) - depth(b));
      moveBy([...ids], by, (k) => top + 1 + order.indexOf(k));
    },
  };
}
const WRITTEN = ['note', 'text', 'shape', 'section'];
export function open(id: string, mayChange: boolean) {
  const t = thingOf(id);
  if (!t) return;
  if (!isItem(t)) go(`notes/${id}`);
  else if (mayChange && WRITTEN.includes(t.kind)) setDesk({ chosen: [id], editing: id });
}

function resizing(e: PointerEvent, id: string): Gesture {
  const item = thingOf(id) as Item;
  const el = elementOf(id)!;
  const [w, h] = [el.offsetWidth, el.offsetHeight];
  const free = item.kind === 'shape' || item.kind === 'section';
  let size = { w, h };
  const show = (s: typeof size) => {
    el.style.width = `${s.w}px`;
    el.style[item.kind === 'note' ? 'minHeight' : 'height'] = item.kind === 'text' ? '' : `${s.h}px`;
    drawLines();
  };
  return {
    move(m) {
      const [dx, dy] = [(m.clientX - e.clientX) / camera().zoom, (m.clientY - e.clientY) / camera().zoom];
      const wide = Math.max(SMALLEST, Math.round(w + dx));
      if (item.kind === 'note') size = { w: Math.max(120, wide), h: Math.max(80, Math.round(h + dy)) };
      else if (item.kind === 'text') size = { w: Math.max(80, wide), h: 0 };
      else if (free) size = { w: wide, h: Math.max(SMALLEST, Math.round(h + dy)) };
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
  const before = desk().chosen;
  const things = [...document.querySelectorAll<HTMLElement>('.world > [data-id]')].map((el) => ({
    id: el.dataset.id!,
    at: (el.querySelector('[data-line]') ?? el).getBoundingClientRect(),
  }));
  return {
    move(m) {
      const box = between(e, m);
      showFrame(frame, box);
      // A section is chosen only as a whole, so what is in it can be chosen without it.
      const isIn = ({ id, at }: (typeof things)[number]) => (thingKind(id) === 'section' ? holds(box, at) : overlaps(at, box));
      const chosen = [...new Set([...before, ...things.filter(isIn).map((t) => t.id)])];
      if (chosen.join() !== desk().chosen.join()) setDesk({ chosen });
    },
    end() {
      frame.style.display = 'none';
    },
  };
}

/** A shape or a section as large as you drag it, or of the usual size after a click. */
const USUAL = { shape: { w: 200, h: 120 }, section: { w: 640, h: 460 } };
function sizing(e: PointerEvent, kind: 'shape' | 'section', frame: HTMLElement): Gesture {
  let box: DOMRect | undefined;
  return {
    move(m) {
      box = between(e, m);
      showFrame(frame, box);
    },
    end(keep) {
      frame.style.display = 'none';
      if (!keep) return;
      const at = camera().toWorld(box?.x ?? e.clientX, box?.y ?? e.clientY);
      const [w, h] = [(box?.width ?? 0) / camera().zoom, (box?.height ?? 0) / camera().zoom];
      const drawn = w > SMALLEST / 2 && h > SMALLEST / 2;
      const size = drawn ? { w: Math.round(w), h: Math.round(h) } : USUAL[kind];
      const corner = drawn ? at : { x: at.x - size.w / 2, y: at.y - size.h / 2 };
      const { shape, fill } = desk();
      const made = add({
        kind,
        ...size,
        x: Math.round(corner.x),
        y: Math.round(corner.y),
        c: kind === 'shape' ? fill : 0,
        text: '',
        ...(kind === 'shape' && { shape }),
      });
      setDesk({ tool: 'select', chosen: [made.id], editing: made.id });
    },
  };
}

/** A connector, from wherever you start to wherever you let go. It holds on to whatever is there. */
function connecting(e: PointerEvent, line: SVGPathElement): Gesture {
  const all = new Map(boxes().map((b) => [b.id, b]));
  const endAt = (m: PointerEvent): End => {
    const id = document
      .elementsFromPoint(m.clientX, m.clientY)
      .map((x) => x.closest<HTMLElement>('.world > [data-id]')?.dataset.id)
      .find(Boolean);
    const { x, y } = camera().toWorld(m.clientX, m.clientY);
    const holds = id && !['line', 'draw', 'section'].includes(thingKind(id) ?? '');
    return { ...(holds && { i: id }), x: Math.round(x), y: Math.round(y) };
  };
  const from = endAt(e);
  let to = from;
  let held: HTMLElement | null = null;
  const mark = (id?: string) => {
    held?.classList.remove('target');
    held = id && id !== from.i ? elementOf(id) : null;
    held?.classList.add('target');
  };
  return {
    move(m) {
      to = endAt(m);
      if (to.i && to.i === from.i) to = { x: to.x, y: to.y };
      mark(to.i);
      line.setAttribute('d', pathOf(from, to, all));
    },
    end(keep) {
      line.setAttribute('d', '');
      mark();
      if (!keep || Math.hypot(to.x - from.x, to.y - from.y) * camera().zoom < 12) return;
      const made = add({ kind: 'line', x: 0, y: 0, w: 0, h: 0, c: desk().ink, from, to });
      setDesk({ tool: 'select', chosen: [made.id] });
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

const isWriting = (t: EventTarget | null) => !!(t as Element | null)?.closest('textarea, input, .chosen-bar');
/** Starts listening on a board, and returns a way to stop. Once something has begun, the whole window is listened to, so it goes on
    outside the board and always ends, wherever you let go. */
export function listen(aids: Aids, mayChange: boolean) {
  const { surface, frame, line } = aids;
  const fingers = new Map<number, PointerEvent>();
  let gesture: Gesture | null = null;
  let space = false;
  let onEmpty = false;

  const begin = (e: PointerEvent): Gesture | null => {
    const target = e.target as Element;
    const id = target.closest<HTMLElement>('[data-id]')?.dataset.id;
    const { tool } = desk();
    if (e.button === 1 || e.button === 2 || space || tool === 'hand') return panning(e);
    if (e.button) return null;
    if (mayChange) {
      const spot = camera().toWorld(e.clientX, e.clientY);
      if (tool === 'pen') return drawing(e, line);
      if (tool === 'line') return connecting(e, line);
      if (tool === 'shape' || tool === 'section') return sizing(e, tool, frame);
      if (tool === 'note' || tool === 'text' || tool === 'sticker') {
        putDown(tool, spot.x, spot.y);
        return null;
      }
      if (id && target.closest('[data-grip]')) return resizing(e, id);
    }
    // A section is mostly empty space, so it is taken by its name or its edge.
    const inSection = id && thingKind(id) === 'section' && !target.closest('[data-handle]') && !desk().chosen.includes(id);
    if (id && !inSection) return moving(e, id, mayChange, aids);
    if (e.shiftKey && mayChange) return choosing(e, frame);
    return panning(e, () => setDesk({ chosen: [], editing: '' }));
  };
  const finish = (keep: boolean) => {
    gesture?.end(keep);
    gesture = null;
    surface.classList.remove('in-hand');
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
    if (isWriting(e.target)) return;
    // Leaving a text box is what saves it.
    (document.activeElement as HTMLElement | null)?.blur();
    onEmpty =
      !(e.target as Element).closest('[data-id]') ||
      thingKind((e.target as Element).closest<HTMLElement>('[data-id]')!.dataset.id!) === 'section';
    setDesk({ following: '' });
    fingers.set(e.pointerId, e);
    if (fingers.size > 1) return finish(false);
    gesture = begin(e);
  };
  const onMove = (e: PointerEvent) => {
    if (!fingers.has(e.pointerId)) return;
    // The button came up somewhere this page couldn't hear it.
    if (e.pointerType === 'mouse' && !e.buttons) return onUp(e);
    if (fingers.size === 2) {
      const from = spread();
      fingers.set(e.pointerId, e);
      const to = spread();
      camera().pan(to.x - from.x, to.y - from.y);
      camera().zoomBy(to.far / from.far, to.x, to.y);
      return;
    }
    fingers.set(e.pointerId, e);
    surface.classList.add('in-hand');
    gesture?.move(e);
  };
  const onUp = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    finish(e.type !== 'pointercancel');
  };
  const onDouble = (e: MouseEvent) => {
    if (!mayChange || desk().tool !== 'select' || !onEmpty || isWriting(e.target)) return;
    const { x, y } = camera().toWorld(e.clientX, e.clientY);
    putDown('note', x, y);
  };
  const onWheel = (e: WheelEvent) => {
    if ((e.target as Element).closest('.drawer')) return;
    e.preventDefault();
    setDesk({ following: '' });
    // Some mice count in lines instead of pixels.
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 400 : 1;
    const [dx, dy] = [e.deltaX * unit, e.deltaY * unit];
    if (e.ctrlKey || e.metaKey) camera().zoomBy(Math.exp(-Math.max(-60, Math.min(60, dy)) / 100), e.clientX, e.clientY);
    else if (e.shiftKey && !dx) camera().pan(-dy, 0);
    else camera().pan(-dx, -dy);
  };
  const onSpace = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || /^(INPUT|TEXTAREA|BUTTON)$/.test((e.target as Element).tagName)) return;
    space = e.type === 'keydown';
    surface.classList.toggle('grab', space);
  };

  const stop = new AbortController();
  const { signal } = stop;
  surface.addEventListener('pointerdown', onDown, { signal });
  // Keeps the browser from selecting text, dragging pictures, or taking the cursor out of a post-it that was just put down.
  surface.addEventListener('mousedown', (e) => !isWriting(e.target) && e.preventDefault(), { signal });
  surface.addEventListener('contextmenu', (e) => !isWriting(e.target) && e.preventDefault(), { signal });
  surface.addEventListener('dblclick', onDouble, { signal });
  // Over the tools as well, or the browser would try to move the page or go back a page there.
  surface.parentElement!.addEventListener('wheel', onWheel, { signal, passive: false });
  addEventListener('pointermove', onMove, { signal });
  addEventListener('pointerup', onUp, { signal });
  addEventListener('pointercancel', onUp, { signal });
  addEventListener('blur', () => fingers.size && (fingers.clear(), finish(true)), { signal });
  addEventListener('keydown', onSpace, { signal });
  addEventListener('keyup', onSpace, { signal });
  return () => stop.abort();
}
