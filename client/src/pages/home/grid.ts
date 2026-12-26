// The home screen is a grid of square cells. A widget takes 1, 2 or 4 of them, and never lies on another.
import type { Widget } from '../../../../shared/model.ts';

export const SPAN = { s: { w: 1, h: 1 }, m: { w: 2, h: 1 }, l: { w: 2, h: 2 } } as const;
export const GAP = 16;

/** What a new person finds. Someone's own arrangement replaces it with the first change. */
const FIRST: Widget[] = [
  { id: 'weather', size: 's', x: 0, y: 0 },
  { id: 'date', size: 's', x: 1, y: 0 },
  { id: 'tasks', size: 'l', x: 0, y: 1 },
  { id: 'sprint', size: 'm', x: 0, y: 3 },
  { id: 'pet', size: 'l', x: 2, y: 0 },
  { id: 'music', size: 'l', x: 2, y: 2 },
  { id: 'toss', size: 'l', x: 4, y: 0 },
  { id: 'review', size: 'm', x: 4, y: 2 },
  { id: 'inbox', size: 's', x: 4, y: 3 },
  { id: 'board', size: 's', x: 5, y: 3 },
];
const FIRST_WIDTH = 6;
/** The first arrangement, in the middle of a screen this wide. */
export const firstWidgets = (cols: number) => {
  const side = Math.max(0, Math.floor((cols - FIRST_WIDTH) / 2));
  return FIRST.map((w) => ({ ...w, x: w.x + side }));
};

/** Gives every widget the cell it wants, or the nearest free one. Those earlier in the list choose first. */
export function place(widgets: Widget[], cols: number): Widget[] {
  const taken = new Set<string>();
  const cells = (w: Widget, x: number, y: number) => {
    const span = SPAN[w.size];
    return Array.from({ length: span.w * span.h }, (_, i) => `${x + (i % span.w)},${y + Math.floor(i / span.w)}`);
  };
  return widgets.map((w) => {
    const last = Math.max(0, cols - SPAN[w.size].w);
    const wish = { x: Math.min(last, Math.max(0, Math.round(w.x))), y: Math.max(0, Math.round(w.y)) };
    let best = { ...wish, far: Infinity };
    // No row further down than this can be nearer than one that is certainly free.
    for (let y = 0; y <= wish.y + widgets.length * 2; y++)
      for (let x = 0; x <= last; x++) {
        const far = Math.hypot(x - wish.x, y - wish.y);
        if (far < best.far && !cells(w, x, y).some((c) => taken.has(c))) best = { x, y, far };
      }
    cells(w, best.x, best.y).forEach((c) => taken.add(c));
    return { ...w, x: best.x, y: best.y };
  });
}
/** Puts one widget somewhere. It goes first, so the others make room for it. */
export const putAt = (widgets: Widget[], id: string, at: Pick<Widget, 'x' | 'y'>, cols: number) => {
  const moved = widgets.find((w) => w.id === id);
  return moved ? place([{ ...moved, ...at }, ...widgets.filter((w) => w.id !== id)], cols) : widgets;
};
export const inReadingOrder = (widgets: Widget[]) => widgets.toSorted((a, b) => a.y - b.y || a.x - b.x);
export const rowsOf = (widgets: Widget[]) => Math.max(0, ...widgets.map((w) => w.y + SPAN[w.size].h));
