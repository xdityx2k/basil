// Where a pet can be: on your screen, over everything, or in its own garden. A world tells it what there is to stand on.
import { useWhere } from '../where.ts';
import { VIEW } from './view.ts';

export interface Spot {
  x: number;
  y: number;
}
/** Something to stand on: how far to the left and right it goes, and how high it is. */
export interface Ledge {
  from: number;
  to: number;
  y: number;
}
export interface World {
  /** How wide the pet's picture is here. Every other place is in the same pixels. */
  width: number;
  ledges(): Ledge[];
  /** The lowest it can be carried. */
  floor(): number;
  /** Calls back whenever what there is to stand on may have changed, and returns how to stop. */
  watch(changed: () => void): () => void;
  /** Where its food goes. Without a bowl, it falls down next to it. */
  bowl?(): Spot;
  /** The way into its house, and how much smaller it is in there. */
  door?(): { outside: Spot; inside: Spot; scale: number };
}
const SHAPE = VIEW.high / VIEW.wide;
export const heightOf = (w: World) => Math.round(w.width * SHAPE);
/** How far its paws are above the lower edge of its picture. */
export const groundOf = (w: World) => (w.width * VIEW.ground) / VIEW.wide;

const FLOOR = 4;
const LEAST = 24;
/** Your screen: the bottom of it, the Dock, and on the home screen the cards beside your work. */
export const screenWorld = (): World => {
  const width = innerWidth > 820 ? 190 : 146;
  return {
    width,
    floor: () => innerHeight,
    // Another app opens, the window changes size, or a card goes away.
    watch(changed) {
      let timer: number | undefined;
      const soon = () => {
        clearTimeout(timer);
        timer = window.setTimeout(changed, 160);
      };
      const stop = useWhere.subscribe(soon);
      addEventListener('resize', soon);
      addEventListener('scroll', soon, { capture: true, passive: true });
      return () => {
        clearTimeout(timer);
        stop();
        removeEventListener('resize', soon);
        removeEventListener('scroll', soon, { capture: true });
      };
    },
    ledges() {
      const y = innerHeight - FLOOR;
      const edge = width / 2;
      const paws = width / 4;
      const dock = document.querySelector('.dock-back')?.getBoundingClientRect();
      const cards = [...document.querySelectorAll('.screen.on .home aside > *')].map((el) => el.getBoundingClientRect());
      const onTop = (r: DOMRect): Ledge => ({ from: r.left + paws, to: r.right - paws, y: r.top + 3 });
      const ground: Ledge[] = dock
        ? [{ from: edge, to: dock.left - edge * 0.8, y }, onTop(dock), { from: dock.right + edge * 0.8, to: innerWidth - edge, y }]
        : [{ from: edge, to: innerWidth - edge, y }];
      const high = cards.filter((r) => r.top > width * 0.7 && r.top < innerHeight - width * 0.7).map(onTop);
      return [...ground, ...high].filter((l) => l.to - l.from > LEAST);
    },
  };
};

const reach = (l: Ledge, x: number) => Math.max(l.from, Math.min(l.to, x));
export const placeOn = (l: Ledge, x: number): Spot => ({ x: reach(l, x), y: l.y });
/** The first thing under a place. With nothing right below, the nearest one to the side. */
export function ledgeUnder(world: World, { x, y }: Spot, all = world.ledges()): Ledge | undefined {
  const paws = world.width / 4;
  const below = all.filter((l) => l.y >= y - 4);
  const straight = below.filter((l) => x >= l.from - paws && x <= l.to + paws);
  const far = (l: Ledge) => Math.abs(reach(l, x) - x);
  if (straight.length) return straight.reduce((a, b) => (b.y < a.y ? b : a));
  return (below.length ? below : all).toSorted((a, b) => far(a) - far(b))[0];
}
