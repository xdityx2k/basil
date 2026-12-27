// What every gesture has in common.
import { camera } from '../desk.ts';

export interface Gesture {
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
/** How far a pointer moves before it is a drag and not a click. */
export const STARTS = 3;

/** The box between two pointers, on screen. */
export const between = (a: PointerEvent, b: PointerEvent) =>
  new DOMRect(
    Math.min(a.clientX, b.clientX),
    Math.min(a.clientY, b.clientY),
    Math.abs(b.clientX - a.clientX),
    Math.abs(b.clientY - a.clientY),
  );
export function showFrame(frame: HTMLElement, box: DOMRect) {
  const { left, top } = frame.parentElement!.getBoundingClientRect();
  frame.style.cssText = `display:block;left:${box.x - left}px;top:${box.y - top}px;width:${box.width}px;height:${box.height}px`;
}
/** How far a pointer has come, on the board. */
export const wayOf = (from: PointerEvent, to: PointerEvent) => ({
  x: (to.clientX - from.clientX) / camera().zoom,
  y: (to.clientY - from.clientY) / camera().zoom,
});
