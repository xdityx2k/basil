// Where a pet can stand: the bottom of the screen, the Dock, and on the home screen the cards beside your work.
import { HEIGHT, WIDTH } from './moves.ts';

export interface Ledge {
  /** How far to the left and right it can go, and how high it is. */
  from: number;
  to: number;
  y: number;
}
const FLOOR = 5;
const PAWS = WIDTH / 4;
const LEAST = 24;

export function ledges(): Ledge[] {
  // On a phone it walks on the row of apps.
  const y = (document.querySelector('.desk > .tabs')?.getBoundingClientRect().top ?? innerHeight) - FLOOR;
  const edge = WIDTH / 2;
  const dock = document.querySelector('.dock-back')?.getBoundingClientRect();
  const cards = [...document.querySelectorAll('.screen.on .home aside > *')].map((el) => el.getBoundingClientRect());
  const onTop = (r: DOMRect) => ({ from: r.left + PAWS, to: r.right - PAWS, y: r.top + 3 });
  const all: Ledge[] = [
    ...(dock
      ? [{ from: edge, to: dock.left - edge * 0.8, y }, onTop(dock), { from: dock.right + edge * 0.8, to: innerWidth - edge, y }]
      : [{ from: edge, to: innerWidth - edge, y }]),
    ...cards.filter((r) => r.top > HEIGHT && r.top < innerHeight - HEIGHT).map(onTop),
  ];
  return all.filter((l) => l.to - l.from > LEAST);
}
const reach = (l: Ledge, x: number) => Math.max(l.from, Math.min(l.to, x));
/** The first thing under a place. With nothing right below, the nearest one to the side. */
export function ledgeUnder(x: number, y: number, all = ledges()): Ledge | undefined {
  const below = all.filter((l) => l.y >= y - 4);
  const straight = below.filter((l) => x >= l.from - PAWS && x <= l.to + PAWS);
  const far = (l: Ledge) => Math.abs(reach(l, x) - x);
  if (straight.length) return straight.reduce((a, b) => (b.y < a.y ? b : a));
  return (below.length ? below : all).toSorted((a, b) => far(a) - far(b))[0];
}
export const placeOn = (l: Ledge, x: number) => ({ x: reach(l, x), y: l.y });
