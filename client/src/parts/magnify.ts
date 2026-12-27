// The Dock's magnification: icons grow as the pointer nears them and push their neighbours aside, like water rather than like steps.
// Everything happens in one loop that only writes transforms, and the loop stops as soon as nothing moves.
import { useEffect, type RefObject } from 'react';

/** Icons are laid out at the size they can grow to, so they stay sharp, and rest at this part of it. */
export const REST = 0.7;
const GROWTH = 1 / REST - 1;
/** How far the effect reaches, in pixels. */
const REACH = 170;
/** How quickly the size and the pointer are followed, in milliseconds. */
const RISE = 90;
const FOLLOW = 38;

interface Tile {
  el: HTMLElement;
  /** Its middle and width when nothing is magnified. */
  middle: number;
  width: number;
}
/** From 1 right under the pointer to 0 at the edge of its reach, without a corner anywhere. */
const near = (distance: number) => (Math.abs(distance) >= REACH ? 0 : (1 + Math.cos((Math.PI * distance) / REACH)) / 2);

export function useMagnify(dock: RefObject<HTMLElement | null>, back: RefObject<HTMLElement | null>, off: boolean) {
  useEffect(() => {
    const el = dock.current!;
    if (off || matchMedia('(hover: none), (prefers-reduced-motion: reduce)').matches) return;
    let tiles: Tile[] = [];
    let [amount, wanted, x, pointer, frame, last] = [0, 0, 0, 0, 0, 0];

    const draw = (time: number) => {
      const passed = Math.min(48, time - last);
      last = time;
      amount += (wanted - amount) * (1 - Math.exp(-passed / RISE));
      x += (pointer - x) * (1 - Math.exp(-passed / FOLLOW));
      const still = Math.abs(wanted - amount) < 0.002 && Math.abs(pointer - x) < 0.2;
      if (still) amount = wanted;
      const growth = tiles.map((t) => near(x - t.middle) * GROWTH * amount);
      const extra = growth.reduce((sum, g, i) => sum + g * tiles[i]!.width, 0);
      let before = 0;
      tiles.forEach((t, i) => {
        const own = growth[i]! * t.width;
        t.el.style.transform = amount
          ? `translateX(${(before + own / 2 - extra / 2).toFixed(2)}px) scale(${(REST * (1 + growth[i]!)).toFixed(4)})`
          : '';
        before += own;
      });
      const [left, right] = back.current!.querySelectorAll<HTMLElement>('i');
      left!.style.transform = `translateX(${(-extra / 2).toFixed(1)}px)`;
      right!.style.transform = `translateX(${(extra / 2).toFixed(1)}px)`;
      frame = still ? 0 : requestAnimationFrame(draw);
    };
    const run = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const edge = el.getBoundingClientRect().left;
      tiles = [...el.querySelectorAll<HTMLElement>('.app')].map((app) => {
        const li = app.closest('li')!;
        return { el: app, middle: edge + li.offsetLeft + li.offsetWidth / 2, width: li.offsetWidth };
      });
      wanted = 1;
      pointer = e.clientX;
      if (amount < 0.05) x = pointer;
      run();
    };
    const onMove = (e: PointerEvent) => {
      pointer = e.clientX;
      if (wanted) run();
    };
    const onLeave = () => {
      wanted = 0;
      run();
    };
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    const ends = [...back.current!.querySelectorAll<HTMLElement>('i')];
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      for (const moved of [...tiles.map((t) => t.el), ...ends]) moved.style.transform = '';
    };
  }, [dock, back, off]);
}
