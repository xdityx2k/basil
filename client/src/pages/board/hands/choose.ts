import { boxes, camera, choose, desk, isLocked } from '../desk.ts';
import { overlaps, type Box } from '../camera.ts';
import { between, showFrame, type Gesture } from './gesture.ts';

const holds = (a: Box, b: Box) => a.x <= b.x && a.x + a.w >= b.x + b.w && a.y <= b.y && a.y + a.h >= b.y + b.h;
/** Draws a box, and chooses everything it touches. */
export function choosing(e: PointerEvent, frame: HTMLElement): Gesture {
  const before = desk().chosen;
  const all = boxes().filter((b) => !isLocked(b.id));
  return {
    move(m) {
      const seen = between(e, m);
      showFrame(frame, seen);
      const { zoom } = camera();
      const box = { ...camera().toWorld(seen.x, seen.y), w: seen.width / zoom, h: seen.height / zoom };
      // A section is chosen only as a whole, so what is in it can be chosen without it.
      const isIn = (b: (typeof all)[number]) => (b.kind === 'section' ? holds(box, b) : overlaps(b, box));
      const chosen = [...new Set([...before, ...all.filter(isIn).map((b) => b.id)])];
      if (chosen.length !== desk().chosen.length) choose(chosen);
    },
    end() {
      frame.style.display = 'none';
    },
  };
}
