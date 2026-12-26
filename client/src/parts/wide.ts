import { useSyncExternalStore } from 'react';

/** Wide enough to show a list and what is open in it side by side. Matches the breakpoint in styles/panes.css and styles/small.css. */
const query = matchMedia('(min-width: 821px)');
export const isWide = () => query.matches;
export const useWide = () =>
  useSyncExternalStore((f) => {
    query.addEventListener('change', f);
    return () => query.removeEventListener('change', f);
  }, isWide);
