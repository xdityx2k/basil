// How Basil looks for you: the dock or a sidebar, light or dark. Saved with your account, so it follows you between devices.
import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import type { Pref, WallId } from '../../../shared/model.ts';
import { get, put, useBasil } from './store.ts';

const NONE: string[] = [];
export const useLook = () => {
  const look = useBasil((s) => s.prefs.find((p) => p.id === 'look'));
  return {
    layout: look?.layout ?? 'dock',
    theme: look?.theme ?? 'auto',
    wall: look?.wall ?? 'basil',
    tickets: look?.tickets ?? 'list',
    slim: !!look?.slim,
    shut: look?.shut ?? NONE,
  } as const;
};
export const setLook = (change: Pick<Pref, 'layout' | 'theme' | 'wall' | 'tickets' | 'slim' | 'shut' | 'widths'>) =>
  put('prefs', { ...get().prefs.find((p) => p.id === 'look'), ...change, id: 'look' });

/** Everything that has a width of its own, in pixels. The styles know them as --w-inbox and so on. */
export const WIDTHS = {
  sidebar: { usual: 268, least: 210, most: 420 },
  inbox: { usual: 340, least: 250, most: 560 },
  talk: { usual: 400, least: 300, most: 680 },
  settings: { usual: 288, least: 200, most: 420 },
  company: { usual: 336, least: 280, most: 520 },
  /** 0: as wide as there is room for. */
  column: { usual: 0, least: 200, most: 480 },
  map: { usual: 0, least: 100, most: 360 },
  tray: { usual: 216, least: 180, most: 420 },
} as const;
export type WidthId = keyof typeof WIDTHS;
const useWidths = () => useBasil((s) => s.prefs.find((p) => p.id === 'look'))?.widths;
export const useWidth = (id: WidthId) => useWidths()?.[id] ?? WIDTHS[id].usual;
export function saveWidth(id: WidthId, width: number) {
  const { [id]: _, ...rest } = get().prefs.find((p) => p.id === 'look')?.widths ?? {};
  // Set right away, so nothing jumps while the page catches up.
  if (width === WIDTHS[id].usual) document.documentElement.style.removeProperty(`--w-${id}`);
  else document.documentElement.style.setProperty(`--w-${id}`, `${width}px`);
  setLook({ widths: width === WIDTHS[id].usual ? rest : { ...rest, [id]: width } });
}
export function useMyWidths() {
  const widths = useWidths();
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    for (const id of Object.keys(WIDTHS)) {
      const width = widths?.[id];
      if (width) style.setProperty(`--w-${id}`, `${width}px`);
      else style.removeProperty(`--w-${id}`);
    }
  }, [widths]);
}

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

export const wallPicture = (id: WallId, small = false) => `walls/${id}${small ? '-small' : ''}.webp`;
/** Basil's own wallpaper changes with day and night, so it comes from the styles. The others are the same all day. */
export function useWall() {
  const { wall } = useLook();
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    // The small copy lies underneath, because it is there first.
    for (const [name, small] of [
      ['--wall', false],
      ['--wall-soon', true],
    ] as const) {
      if (wall === 'basil') style.removeProperty(name);
      else style.setProperty(name, `url("${new URL(wallPicture(wall, small), document.baseURI)}")`);
    }
  }, [wall]);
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
