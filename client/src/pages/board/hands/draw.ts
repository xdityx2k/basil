import { add, remove } from '../commands.ts';
import { camera, desk, PENS } from '../desk.ts';
import { EDGE, strokeOf } from '../ink.ts';
import type { Gesture } from './gesture.ts';

/** A line with the brush in your hand. With Shift it is straight. */
export function drawing(e: PointerEvent, line: SVGPathElement): Gesture {
  const { brush, brushes } = desk();
  const { c, thick } = brushes[brush];
  const start = camera().toWorld(e.clientX, e.clientY);
  let points = [start];
  const show = () => line.setAttribute('d', strokeOf(points));
  line.setAttribute('class', `ink b-${brush}`);
  line.setAttribute('stroke', PENS[c]!);
  line.style.strokeWidth = `${thick}`;
  show();
  return {
    move(m) {
      if (m.shiftKey) points = [start, camera().toWorld(m.clientX, m.clientY)];
      else
        for (const p of m.getCoalescedEvents?.() ?? [m]) {
          const at = camera().toWorld(p.clientX, p.clientY);
          const last = points.at(-1)!;
          if (Math.hypot(at.x - last.x, at.y - last.y) * camera().zoom > 2) points.push(at);
        }
      show();
    },
    end(keep) {
      line.setAttribute('d', '');
      line.setAttribute('class', 'ink');
      line.removeAttribute('style');
      if (!keep) return;
      const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
      const [x, y] = [Math.min(...xs) - EDGE, Math.min(...ys) - EDGE];
      add({
        kind: 'draw',
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(Math.max(...xs) - x + EDGE),
        h: Math.round(Math.max(...ys) - y + EDGE),
        c,
        brush,
        thick,
        pts: points.map((p) => `${(p.x - x).toFixed(1)},${(p.y - y).toFixed(1)}`).join(' '),
      });
    },
  };
}

const REACH = 7;
/** Rubs out every pen line it touches. Nothing else on the board is harmed. */
export function erasing(e: PointerEvent): Gesture {
  const gone = new Map<string, Element>();
  const rub = (m: PointerEvent) => {
    for (const [dx, dy] of [
      [0, 0],
      [REACH, 0],
      [-REACH, 0],
      [0, REACH],
      [0, -REACH],
    ] as const)
      for (const el of document.elementsFromPoint(m.clientX + dx, m.clientY + dy)) {
        const drawn = el.closest<HTMLElement>('.th.draw');
        if (!drawn) continue;
        gone.set(drawn.dataset.id!, drawn);
        drawn.classList.add('rubbed');
      }
  };
  rub(e);
  return {
    move: (m) => (m.getCoalescedEvents?.() ?? [m]).forEach(rub),
    end(keep) {
      if (keep && gone.size) remove([...gone.keys()]);
      else gone.forEach((el) => el.classList.remove('rubbed'));
    },
  };
}
