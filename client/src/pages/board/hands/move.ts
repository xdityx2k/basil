import { flushSync } from 'react-dom';
import { go } from '../../../nav.ts';
import { around, overlaps, type Box, type Spot } from '../camera.ts';
import { copy, moveBy, writeOn } from '../commands.ts';
import { boxes, camera, choose, desk, elementOf, isLocked, itemOf, setDesk, withGroups, type Placed } from '../desk.ts';
import { drawLines } from '../lines.ts';
import { placeOf } from '../looks.ts';
import { STARTS, wayOf, type Aids, type Gesture } from './gesture.ts';

/** Stickers and pen lines that lie on something go along with it, and so does everything in a section. */
export function withPassengers(ids: string[], all: Placed[]) {
  const under = all.filter((b) => ids.includes(b.id));
  const riders = all.filter((b) => {
    if (ids.includes(b.id) || b.kind === 'section' || isLocked(b.id)) return false;
    const light = b.kind === 'sticker' || b.kind === 'draw';
    const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
    return under.some((u) => (light || u.kind === 'section') && cx > u.x && cx < u.x + u.w && cy > u.y && cy < u.y + u.h);
  });
  return [...under, ...riders];
}

const NEAR = 6;
/** Finds the nearest edge or middle that what you move could line up with. */
function guidesFor(box: Box, others: Box[]) {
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

/** Moves what you have chosen. With Option it moves a copy, and with Command nothing lines up. */
export function moving(e: PointerEvent, id: string, mayChange: boolean, { across, down }: Aids): Gesture {
  const { chosen } = desk();
  const was = chosen.includes(id);
  const adds = e.shiftKey || e.metaKey || e.ctrlKey;
  const mates = withGroups([id]);
  if (adds) choose(was ? chosen.filter((x) => !mates.includes(x)) : [...chosen, id]);
  else if (!was) choose([id]);
  let load: { box: Placed; el: HTMLElement }[] = [];
  let places = new Map<string, Placed>();
  let ids = new Set<string>();
  let whole: Box | undefined;
  let others: Box[] = [];
  let by: Spot = { x: 0, y: 0 };
  let copied = false;

  const show = (spot: Spot) => {
    for (const { box, el } of load) {
      const [x, y] = [box.x + spot.x, box.y + spot.y];
      el.style.transform = placeOf(x, y, itemOf(box.id)?.turn);
      places.set(box.id, { ...box, x, y });
    }
    drawLines(places, ids, spot);
  };
  const start = () => {
    if (e.altKey) {
      // The copies have to be on the board before they can be moved.
      flushSync(() => choose(copy(desk().chosen, { x: 0, y: 0 })));
      copied = true;
    }
    const all = boxes();
    places = new Map(all.map((b) => [b.id, b]));
    const taken = withPassengers(
      desk().chosen.filter((x) => !isLocked(x)),
      all,
    );
    ids = new Set(taken.map((b) => b.id));
    const solid = taken.filter((b) => b.kind !== 'line');
    load = solid.flatMap((box) => elementOf(box.id) ?? []).map((el, i) => ({ el, box: solid[i]! }));
    whole = solid.length ? around(solid) : undefined;
    const { seen } = camera();
    others = all.filter((b) => !ids.has(b.id) && !['line', 'draw', 'sticker'].includes(b.kind) && overlaps(b, seen));
  };
  const hideGuides = () => {
    across.style.display = 'none';
    down.style.display = 'none';
  };
  return {
    move(m) {
      if (!mayChange) return;
      if (!ids.size) {
        if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < STARTS) return;
        start();
      }
      by = wayOf(e, m);
      if (m.shiftKey) by = Math.abs(by.x) > Math.abs(by.y) ? { x: by.x, y: 0 } : { x: 0, y: by.y };
      if (whole && !m.metaKey && !m.ctrlKey) {
        const { zoom, x: cx, y: cy } = camera();
        const snap = guidesFor({ ...whole, x: whole.x + by.x, y: whole.y + by.y }, others);
        by = { x: by.x + snap.x.by, y: by.y + snap.y.by };
        down.style.cssText = Number.isNaN(snap.x.line) ? 'display:none' : `display:block;left:${snap.x.line * zoom + cx}px`;
        across.style.cssText = Number.isNaN(snap.y.line) ? 'display:none' : `display:block;top:${snap.y.line * zoom + cy}px`;
      } else hideGuides();
      show(by);
    },
    end(keep) {
      hideGuides();
      if (!ids.size) {
        // A click on something that was already chosen picks it out of its group, or opens it.
        if (!keep || !was || adds) return;
        if (desk().chosen.length > 1) setDesk({ chosen: [id] });
        else openThing(id, mayChange);
        return;
      }
      if (!keep || (!by.x && !by.y)) return show({ x: 0, y: 0 });
      const depth = (k: string) => itemOf(k)?.z ?? 0;
      const top = Math.max(0, ...[...places.keys()].map(depth));
      const order = [...ids].sort((a, b) => depth(a) - depth(b));
      moveBy([...ids], by, { z: (k) => top + 1 + order.indexOf(k), joined: copied });
    },
  };
}
/** What a second click does: words can be changed, pages and tickets open. */
export function openThing(id: string, mayChange: boolean) {
  const item = itemOf(id);
  if (!item) go(`notes/${id}`);
  else if (item.kind === 'card') go(item.t ?? 'tickets');
  else if (mayChange) writeOn(id);
}
