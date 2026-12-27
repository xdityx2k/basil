// Pen lines: how they are stored, and how they become a smooth stroke.
import type { Spot } from './camera.ts';

/** Room around a pen line, so its rounded ends are not cut off. */
export const EDGE = 5;
export function strokeOf(points: Spot[]) {
  const [first, ...rest] = points;
  if (!first) return '';
  if (!rest.length) return `M${first.x} ${first.y}h.01`;
  // Each point bends the line, and the line passes halfway between two points, which takes out the shake of a hand.
  const bends = rest.slice(0, -1).map((p, i) => `Q${p.x} ${p.y} ${(p.x + rest[i + 1]!.x) / 2} ${(p.y + rest[i + 1]!.y) / 2}`);
  const last = rest.at(-1)!;
  return `M${first.x} ${first.y}${bends.join('')}L${last.x} ${last.y}`;
}
export const readPoints = (pts = '') =>
  pts.split(' ').map((p) => {
    const [x = 0, y = 0] = p.split(',').map(Number);
    return { x, y };
  });
/** The sheet a pen line was drawn on, whatever size it has been given since. */
export const sheetOf = (points: Spot[]) => ({
  w: Math.max(...points.map((p) => p.x)) + EDGE,
  h: Math.max(...points.map((p) => p.y)) + EDGE,
});
