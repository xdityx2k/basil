// Where you are lives in the address: #tickets, #notes/n1, #dsn-24 for a ticket, #dsn-24~3 for its third round.
import { useSyncExternalStore, type PointerEvent } from 'react';
import { create } from 'zustand';
import type { StageId, Task } from '../../shared/model.ts';

// The screen changes first and the address follows a moment later, because changing the address makes the browser wait.
const inAddress = () => decodeURIComponent(location.hash.slice(1)) || 'today';
let route = inAddress();
let pending: number | undefined;
const listeners = new Set<() => void>();
const show = (to: string) => {
  route = to;
  listeners.forEach((f) => f());
};
const writeAddress = () => {
  clearTimeout(pending);
  pending = undefined;
  if (inAddress() !== route) location.hash = route;
};
export function go(to: string) {
  if (to === route) return;
  show(to);
  clearTimeout(pending);
  pending = window.setTimeout(writeAddress, 250);
}
addEventListener('hashchange', () => {
  if (pending === undefined && inAddress() !== route) show(inAddress());
});
export const here = () => route;
const listen = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** For buttons that only show something: a mouse acts when it goes down, not when it comes back up. Touch and keys work as usual.
    `show` can run twice for one click, so it must be safe to repeat. */
export const press = (show: () => void) => ({
  onPointerDown: (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.ctrlKey) return;
    // Leaving a text box is what saves it, so that has to happen before its screen goes away.
    (document.activeElement as HTMLElement | null)?.blur();
    show();
  },
  onClick: show,
});
export function useRoute() {
  const [head = '', rest = ''] = useSyncExternalStore(listen, here).split('/');
  const [page = '', round] = head.split('~');
  return { page, rest, round: round ? Number(round) : null };
}

/* What is open on top of the page, and the message at the bottom. */
export type Kind = 'ticket' | 'task' | 'note';
export interface Draft {
  kind?: Kind;
  title?: string;
  tags?: string[];
  stage?: StageId;
  task?: Task;
}
interface Toast {
  text: string;
  action?: string;
  run?: () => void;
  key: number;
}
interface Ui {
  draft: Draft | null;
  searching: boolean;
  toast: Toast | null;
}
export const useUi = create<Ui>()(() => ({ draft: null, searching: false, toast: null }));
export const compose = (draft: Draft = {}) => useUi.setState({ draft });
export const search = () => useUi.setState({ searching: true });
export const toast = (text: string, action?: string, run?: () => void) =>
  useUi.setState({ toast: { text, action, run, key: Date.now() + Math.random() } });
