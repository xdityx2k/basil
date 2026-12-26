// Getting around, and what is open on top of the windows.
import type { PointerEvent } from 'react';
import { create } from 'zustand';
import type { StageId, Task, TeamId, Who } from '../../shared/model.ts';

export { go, useRoute } from './windows.ts';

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
/** A message about to be written to someone. */
export interface Outgoing {
  to?: Who[];
  link?: string;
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
  outgoing: Outgoing | null;
  /** Goes up whenever New or Search closes, so a fresh one is built ahead of the next time. */
  fresh: number;
  toast: Toast | null;
}
export const useUi = create<Ui>()(() => ({ draft: null, searching: false, outgoing: null, fresh: 0, toast: null }));
export const compose = (draft: Draft = {}) =>
  // The one waiting in the background is empty, so anything already filled in needs its own.
  useUi.setState(({ fresh }) => ({ draft, searching: false, fresh: Object.keys(draft).length ? fresh + 1 : fresh }));
export const search = () => useUi.setState({ searching: true, draft: null });
/** Starts a message. With a link, it shares that ticket, design or project. */
export const write = (outgoing: Outgoing = {}) => useUi.setState({ outgoing });
export const closeOverlay = () => useUi.setState(({ fresh }) => ({ draft: null, searching: false, outgoing: null, fresh: fresh + 1 }));
export const toast = (text: string, action?: string, run?: () => void) =>
  useUi.setState({ toast: { text, action, run, key: Date.now() + Math.random() } });
