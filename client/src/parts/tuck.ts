// On a phone or a tablet the Dock floats over the app. Reading on moves it out of the way, and the smallest step back brings it again.
import { useEffect, type RefObject } from 'react';
import { useWhere } from '../where.ts';

/** How far you scroll before it counts, in pixels. */
const ENOUGH = 14;
const TOP = 40;

export function useTuck(dock: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const el = dock.current!;
    const last = new WeakMap<EventTarget, number>();
    const show = () => el.classList.remove('tucked');
    const onScroll = ({ target }: Event) => {
      if (!(target instanceof Element) || !target.closest('.screen.on')) return;
      const now = target.scrollTop;
      const before = last.get(target) ?? 0;
      if (Math.abs(now - before) < ENOUGH) return;
      last.set(target, now);
      // Past the end a page springs back, which is not somebody scrolling.
      const atEnd = now + target.clientHeight > target.scrollHeight - 4;
      if (now < before || now < TOP) show();
      else if (!atEnd) el.classList.add('tucked');
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    const stop = useWhere.subscribe(show);
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      stop();
      show();
    };
  }, [dock, on]);
}
