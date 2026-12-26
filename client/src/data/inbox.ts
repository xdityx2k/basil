// The inbox: conversations between people, and what comes in from WhatsApp, Figma, Tomato and agents, as one list of threads.
import { useMemo } from 'react';
import type { Letter, Mark, Who } from '../../../shared/model.ts';
import { drop, get, patch, put, useBasil, useLevel } from './store.ts';
import { threadsOf, type Thread } from './threads.ts';
import { now } from './time.ts';
import { newId } from './work.ts';

export type { Thread };

export function useThreads() {
  const letters = useBasil((s) => s.letters);
  const messages = useBasil((s) => s.messages);
  const marks = useBasil((s) => s.marks);
  const me = useBasil((s) => s.me);
  const outside = useLevel('inbox') > 0;
  return useMemo(() => threadsOf(letters, outside ? messages : [], marks, me), [letters, messages, marks, me, outside]);
}
export const useUnread = () => useThreads().filter((t) => t.unread && !t.archived).length;

/* What you do with a thread stays with you. */
function mark(id: string, change: Omit<Mark, 'id'>) {
  if (get().marks.some((m) => m.id === id)) patch('marks', id, change);
  else put('marks', { id, ...change });
}
export const read = (t: Thread) => t.unread && mark(t.id, { seen: now() });
export const unread = (t: Thread) => mark(t.id, { seen: '' });
export const star = (t: Thread) => mark(t.id, { star: !t.star });
export const archive = (id: string) => mark(id, { done: now(), seen: now() });
export const bringBack = (id: string) => mark(id, { done: '' });

const samePeople = (a: Who[], b: Who[]) => a.length === b.length && a.every((p) => b.includes(p));
export type NewLetter = Pick<Letter, 'text' | 'subject' | 'link'> & { chat?: string; to: Who[] };
/** Without a subject, a message joins the running conversation you already have with the same people. */
export function send({ to, chat, text, subject, link }: NewLetter): Letter {
  const { me, letters, marks } = get();
  const people = [me, ...to.filter((p) => p !== me)];
  const running = () =>
    threadsOf(letters, [], marks, me).find((t) => !t.subject && samePeople(t.people, people.slice(1)) && t.letters.length)?.id;
  const id = newId('l');
  const at = now();
  chat ??= (!subject && running()) || id;
  // Answering something means you have read it.
  mark(chat, { seen: at });
  return put('letters', {
    id,
    chat,
    who: me,
    people,
    text,
    at,
    ...(subject && { subject }),
    ...(link && { link }),
  });
}
export const unsend = (l: Letter) => drop('letters', l.id);
