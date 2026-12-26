// How Basil looks for you: the dock or a sidebar, light or dark. Saved with your account, so it follows you between devices.
import { useEffect } from 'react';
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
