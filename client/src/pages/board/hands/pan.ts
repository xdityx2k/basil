import { camera } from '../desk.ts';
import { STARTS, type Gesture } from './gesture.ts';

/** Drags the board itself. Letting go while it moves throws it a little further. */
export function panning(e: PointerEvent, onClick?: () => void): Gesture {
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
      if (far < STARTS) return keep ? onClick?.() : undefined;
      const [first, last] = [trail[0]!, trail.at(-1)!];
      const passed = last.at - first.at;
      if (keep && passed > 0 && performance.now() - last.at < 60) camera().throw((last.x - first.x) / passed, (last.y - first.y) / passed);
    },
  };
}
