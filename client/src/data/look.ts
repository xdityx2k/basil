// How Basil looks for you: the dock or a sidebar, light or dark. Saved with your account, so it follows you between devices.
import { useEffect, useSyncExternalStore } from 'react';
import type { Pref } from '../../../shared/model.ts';
import { get, put, useBasil } from './store.ts';

const NONE: string[] = [];
export const useLook = () => {
  const look = useBasil((s) => s.prefs.find((p) => p.id === 'look'));
  return { layout: look?.layout ?? 'dock', theme: look?.theme ?? 'auto', slim: !!look?.slim, shut: look?.shut ?? NONE } as const;
};
export const setLook = (change: Pick<Pref, 'layout' | 'theme' | 'slim' | 'shut'>) =>
  put('prefs', { ...get().prefs.find((p) => p.id === 'look'), ...change, id: 'look' });

/** Claude may set a theme on the page itself, so 'auto' goes back to whatever that was. */
const given = document.documentElement.dataset.theme;
export function useTheme() {
  const { theme } = useLook();
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (theme !== 'auto') dataset.theme = theme;
    else if (given) dataset.theme = given;
    else delete dataset.theme;
  }, [theme]);
}

const night = matchMedia('(prefers-color-scheme: dark)');
const onLook = (f: () => void) => {
  const theme = new MutationObserver(f);
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  night.addEventListener('change', f);
  return () => {
    theme.disconnect();
    night.removeEventListener('change', f);
  };
};
/** For what is drawn by hand. Everything else has its colours from light-dark(). */
export const useDark = () =>
  useSyncExternalStore(onLook, () => {
    const { theme } = document.documentElement.dataset;
    return theme ? theme === 'dark' : night.matches;
  });
