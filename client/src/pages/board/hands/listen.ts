// Everything a mouse, pen or finger can do on a board. While something is being moved, its element is moved directly;
// the change is saved once, when it is let go.
import { camera, choose, desk, isLocked, itemOf, setDesk, thingKind } from '../desk.ts';
import { choosing } from './choose.ts';
import { connecting, fromDot, reconnecting } from './connect.ts';
import { drawing, erasing } from './draw.ts';
import type { Aids, Gesture } from './gesture.ts';
import { making, putDown } from './make.ts';
import { moving, openThing } from './move.ts';
import { panning } from './pan.ts';
import { sizing, type Grip } from './size.ts';

/** Things with a use of their own on the board, which must not start a gesture. */
const isControl = (t: EventTarget | null) => !!(t as Element | null)?.closest('textarea, input, .own');
const LINE = 18;
const PAGE = 400;

/** Starts listening on a board, and returns a way to stop. Once something has begun, the whole window is listened to, so it goes on
    outside the board and always ends, wherever you let go. */
export function listen(aids: Aids) {
  const { surface, frame, line } = aids;
  const fingers = new Map<number, PointerEvent>();
  let gesture: Gesture | null = null;
  let space = false;
  let onEmpty = false;

  const idAt = (t: Element) => t.closest<HTMLElement>('[data-id]')?.dataset.id;
  const openMenu = (e: PointerEvent, id?: string) => () => {
    if (!desk().may.change) return;
    if (id && !desk().chosen.includes(id)) choose([id]);
    if (!id) choose([]);
    const { left, top } = surface.getBoundingClientRect();
    setDesk({ menu: { x: e.clientX - left, y: e.clientY - top } });
  };
  const begin = (e: PointerEvent): Gesture | null => {
    const target = e.target as Element;
    const id = idAt(target);
    const { tool, chosen, may } = desk();
    if (e.button === 2) return panning(e, openMenu(e, id));
    if (e.button === 1 || space || tool === 'hand') return panning(e);
    if (e.button) return null;
    const spot = camera().toWorld(e.clientX, e.clientY);
    if (tool === 'comment' && may.talk) {
      setDesk({ talk: spot });
      return null;
    }
    if (may.change) {
      const { grip, dot, end } = (target.closest('[data-grip], [data-dot], [data-end]') as HTMLElement | null)?.dataset ?? {};
      if (grip) return sizing(e, grip as Grip);
      if (dot) return fromDot(e, line, chosen[0]!, dot);
      if (end) return reconnecting(e, itemOf(chosen[0]!)!, end as 'from' | 'to');
      if (tool === 'pen') return drawing(e, line);
      if (tool === 'eraser') return erasing(e);
      if (tool === 'line') return connecting(e, line);
      if (tool === 'shape' || tool === 'section') return making(e, tool, frame);
      if (tool === 'note' || tool === 'text' || tool === 'sticker') {
        putDown(tool, spot);
        return null;
      }
    }
    // A section is mostly empty space, so it is taken by its name or its edge.
    const inSection = id && thingKind(id) === 'section' && !target.closest('[data-handle]') && !chosen.includes(id);
    if (id && !inSection) {
      if (!isLocked(id)) return moving(e, id, may.change, aids);
      return panning(e, () => choose([id]));
    }
    if (e.shiftKey && may.change) return choosing(e, frame);
    return panning(e, () => choose([]));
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
    if (isControl(e.target)) return;
    // Leaving a text box is what saves it.
    (document.activeElement as HTMLElement | null)?.blur();
    const id = idAt(e.target as Element);
    onEmpty = !id || thingKind(id) === 'section';
    if (desk().following || desk().menu || desk().talk) setDesk({ following: '', menu: null, talk: null });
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
    if (fingers.delete(e.pointerId)) finish(e.type !== 'pointercancel');
  };
  const onDouble = (e: MouseEvent) => {
    const { tool, may } = desk();
    if (tool !== 'select' || isControl(e.target)) return;
    const id = idAt(e.target as Element);
    if (!onEmpty && id) openThing(id, may.change);
    else if (may.change) putDown('note', camera().toWorld(e.clientX, e.clientY));
  };
  const onWheel = (e: WheelEvent & { wheelDeltaY?: number }) => {
    if ((e.target as Element).closest('.drawer, .scr, .menu')) return;
    e.preventDefault();
    if (desk().following) setDesk({ following: '' });
    const unit = e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? PAGE : 1;
    const [dx, dy] = [e.deltaX * unit, e.deltaY * unit];
    // Two fingers move the board and pinch to zoom. A mouse has one wheel, and it zooms. Browsers tell them apart by this ratio.
    const isMouse = !!e.wheelDeltaY && !dx && Math.abs(e.wheelDeltaY) >= 120 && Math.abs(e.wheelDeltaY + 3 * e.deltaY) > 1;
    if (isMouse && !e.shiftKey) camera().glideBy(dy > 0 ? 0.8 : 1.25, e.clientX, e.clientY);
    else if (e.ctrlKey || e.metaKey) camera().zoomBy(Math.exp(-Math.max(-60, Math.min(60, dy)) / 100), e.clientX, e.clientY);
    else if (e.shiftKey && !dx) camera().pan(-dy, 0);
    else camera().pan(-dx, -dy);
  };
  const onSpace = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || (e.target as Element).closest('input, textarea, button')) return;
    e.preventDefault();
    space = e.type === 'keydown';
    surface.classList.toggle('grab', space);
  };

  const stop = new AbortController();
  const { signal } = stop;
  surface.addEventListener('pointerdown', onDown, { signal });
  // Keeps the browser from selecting text, dragging pictures, or taking the cursor out of a post-it that was just put down.
  surface.addEventListener('mousedown', (e) => !isControl(e.target) && e.preventDefault(), { signal });
  surface.addEventListener('contextmenu', (e) => !isControl(e.target) && e.preventDefault(), { signal });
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
