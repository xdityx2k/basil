// Something from the home screen that fills the whole screen. It grows from its card, and Escape brings you back.
import { lazy, Suspense, useEffect, useRef, type ComponentType } from 'react';
import { leaveFull, useUi, type Full } from '../nav.ts';

const SHOWS: Record<Full['what'], ComponentType> = {
  house: lazy(() => import('../pages/house/House.tsx')),
  music: lazy(() => import('../pages/home/PlayerFull.tsx')),
  toss: lazy(() => import('../pages/home/TossFull.tsx')),
};
const NAMES: Record<Full['what'], string> = { house: 'The house', music: 'Record player', toss: 'Paper toss' };
const GROW = 320;

export function FullScreen() {
  const full = useUi((s) => s.full);
  return full && <Filled key={full.what} {...full} />;
}

function Filled({ what, x, y }: Full) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current!;
    el.focus();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.transformOrigin = `${x}px ${y}px`;
      el.animate(
        { transform: ['scale(0.55)', 'none'], opacity: [0, 1], borderRadius: ['40px', '0px'] },
        { duration: GROW, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
      );
    }
    return () => before?.focus?.();
  }, [x, y]);
  // What had the focus may be gone, such as a button that has done its work. Escape still has to bring you back.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && e.target === document.body && leaveFull();
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, []);
  const Show = SHOWS[what];
  return (
    <div
      ref={box}
      className="full-screen"
      role="dialog"
      aria-modal="true"
      aria-label={NAMES[what]}
      tabIndex={-1}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), leaveFull())}
    >
      <Suspense>
        <Show />
      </Suspense>
    </div>
  );
}
