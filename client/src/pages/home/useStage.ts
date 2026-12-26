// Runs a 3D scene on a canvas: loaded when the home screen is first seen, and still whenever it isn't.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

export interface Stage {
  resize(): void;
  start(): void;
  stop(): void;
  free(): void;
}
export function useStage<S extends Stage>(on: boolean, make: (canvas: HTMLCanvasElement) => Promise<S>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<S>();
  const [failed, setFailed] = useState(false);
  const maker = useRef(make);
  const [seen, setSeen] = useState(on);
  if (on && !seen) setSeen(true);

  useEffect(() => {
    const el = canvas.current;
    if (!seen || !el) return;
    let gone = false;
    let made: S | undefined;
    maker.current(el).then(
      (s) => {
        if (gone) return s.free();
        made = s;
        s.resize();
        setStage(s);
      },
      // Without WebGL, the widget shows something that doesn't move.
      () => gone || setFailed(true),
    );
    const watch = new ResizeObserver(() => made?.resize());
    watch.observe(el);
    return () => {
      gone = true;
      watch.disconnect();
      made?.free();
      setStage(undefined);
    };
  }, [seen]);
  useEffect(() => {
    if (!stage || !on) return;
    const run = () => (document.hidden ? stage.stop() : stage.start());
    run();
    document.addEventListener('visibilitychange', run);
    return () => {
      document.removeEventListener('visibilitychange', run);
      stage.stop();
    };
  }, [stage, on]);
  return { canvas, stage, failed };
}

const query = matchMedia('(prefers-color-scheme: dark)');
const listen = (f: () => void) => {
  const theme = new MutationObserver(f);
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  query.addEventListener('change', f);
  return () => {
    theme.disconnect();
    query.removeEventListener('change', f);
  };
};
export const useDark = () =>
  useSyncExternalStore(listen, () => {
    const { theme } = document.documentElement.dataset;
    return theme ? theme === 'dark' : query.matches;
  });
