// Where you are lives in the address: #tickets, #notes/n1, #dsn-24 for a ticket, #dsn-24~3 for its third round.
import { useSyncExternalStore, type PointerEvent } from 'react';
import { create } from 'zustand';
import type { StageId, Task, TeamId, Who } from '../../shared/model.ts';

// The screen changes first and the address follows a moment later, because changing the address makes the browser wait.
const inAddress = () => decodeURIComponent(location.hash.slice(1)) || 'home';
let route = inAddress();
/** The screen in the window. It stays there while the window is closed, so it is still there when the window opens again. */
let inside = route === 'home' ? 'today' : route;
let pending: number | undefined;
let written = '';
const listeners = new Set<() => void>();
const show = (to: string) => {
  route = to;
  if (to !== 'home') inside = to;
  listeners.forEach((f) => f());
};
const writeAddress = () => {
  clearTimeout(pending);
  pending = undefined;
  if (inAddress() !== route) location.hash = written = route;
};
export function go(to: string) {
  if (to === route) return;
  show(to);
  clearTimeout(pending);
  pending = window.setTimeout(writeAddress, 250);
}
addEventListener('hashchange', () => {
  const to = inAddress();
  // News of an address written here can arrive after you have already moved on.
  if (to === route || (pending !== undefined && to === written)) return;
  clearTimeout(pending);
  pending = undefined;
  show(to);
});
export const here = () => route;
const listen = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
/** True while the window is closed and the home screen shows. */
export const useHome = () => useSyncExternalStore(listen, () => route === 'home');
export function useRoute() {
  const [head = '', rest = ''] = useSyncExternalStore(listen, () => inside).split('/');
  const [page = '', round] = head.split('~');
  return { page, rest, round: round ? Number(round) : null };
}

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

/* What is open on top of the page, and the message at the bottom. */
export type Kind = 'ticket' | 'task' | 'note' | 'project' | 'sprint';
export interface Draft {
  kind?: Kind;
  title?: string;
  tags?: string[];
  stage?: StageId;
  brief?: string;
  from?: TeamId;
  who?: Who;
  project?: string;
  sprint?: string;
  /** The private task this ticket replaces. */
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
  /** Goes up whenever New or Search closes, so a fresh one is built ahead of the next time. */
  fresh: number;
  toast: Toast | null;
}
export const useUi = create<Ui>()(() => ({ draft: null, searching: false, fresh: 0, toast: null }));
export const compose = (draft: Draft = {}) =>
  // The one waiting in the background is empty, so anything already filled in needs its own.
  useUi.setState(({ fresh }) => ({ draft, searching: false, fresh: Object.keys(draft).length ? fresh + 1 : fresh }));
export const search = () => useUi.setState({ searching: true, draft: null });
export const closeOverlay = () => useUi.setState(({ fresh }) => ({ draft: null, searching: false, fresh: fresh + 1 }));
export const toast = (text: string, action?: string, run?: () => void) =>
  useUi.setState({ toast: { text, action, run, key: Date.now() + Math.random() } });
