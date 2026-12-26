// Where you are lives in the address: #tickets, #notes/n1, #dsn-24 for a ticket, #dsn-24~3 for its third round.
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { StageId, Task } from '../../shared/model.ts';

export const go = (to: string) => {
  location.hash = to;
};
const read = () => decodeURIComponent(location.hash.slice(1)) || 'today';
const listen = (f: () => void) => {
  addEventListener('hashchange', f);
  return () => removeEventListener('hashchange', f);
};
export function useRoute() {
  const [head = '', rest = ''] = useSyncExternalStore(listen, read).split('/');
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
