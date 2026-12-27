// Everything that needs you, as one list: tickets you have, things people sent you, your own tasks, and messages from outside.
import { useMemo } from 'react';
import type { Comment, Feedback, Mark, Task, Ticket, Who } from '../../../shared/model.ts';
import { archive, bringBack, mark, useThreads } from './inbox.ts';
import { personIn } from './people.ts';
import { patch, useBasil } from './store.ts';
import type { Thread } from './threads.ts';
import { now } from './time.ts';
import { moveTicket } from './work.ts';

interface Shared {
  id: string;
  title: string;
  /** Who it is with, and what they last said. */
  who: Who;
  says: string;
  at: string;
  unread: boolean;
  done: boolean;
}
export type Todo = Shared & ({ kind: 'ticket'; ticket: Ticket } | { kind: 'task'; task: Task } | { kind: 'thread'; thread: Thread });

export const titleOf = (text: string) => text.split('\n')[0]!.slice(0, 70);

/** When you last had a look at a ticket. Whoever answers has read what was there. */
export const lookedAt = (t: Ticket, said: { who: Who; at: string }[], me: Who, seen = '') =>
  [seen, t.picked ?? '', t.at, ...said.filter((x) => x.who === me).map((x) => x.at)].reduce((a, b) => (a > b ? a : b));
/** A ticket is news when you haven't picked it up yet, or when someone wrote in it since you last looked. */
export function ofTicket(t: Ticket, said: (Comment | Feedback)[], me: Who, seen = ''): Todo {
  const last = said.filter((x) => x.who !== me).reduce<Comment | Feedback | undefined>((a, b) => (a && a.at > b.at ? a : b), undefined);
  const since = lookedAt(t, said, me, seen);
  const waiting = t.picked === null && !seen;
  const done = t.stage === 'done';
  return {
    kind: 'ticket',
    ticket: t,
    id: t.id,
    title: t.title,
    who: last?.who ?? t.by ?? '',
    says: last?.text ?? '',
    at: last?.at ?? t.picked ?? t.at,
    unread: !done && (waiting || (!!last && last.at > since)),
    done,
  };
}
const ofTask = (t: Task, me: Who): Todo => ({
  kind: 'task',
  task: t,
  id: t.id,
  title: t.text,
  who: me,
  says: '',
  at: t.order > 1e11 ? new Date(t.order).toISOString() : '',
  unread: false,
  done: t.done,
});
const ofThread = (t: Thread, name: (who: Who) => string): Todo => ({
  kind: 'thread',
  thread: t,
  id: t.id,
  title: t.subject || (t.message ? t.message.suggest || titleOf(t.text) : t.people.map(name).join(', ')),
  who: t.message ? t.who : (t.people.find((p) => p === t.who) ?? t.people[0]!),
  says: t.text,
  at: t.at,
  unread: t.unread && !t.archived,
  done: t.archived,
});

export function useTodos(): Todo[] {
  const threads = useThreads();
  const people = useBasil((s) => s.people);
  const me = useBasil((s) => s.me);
  const tickets = useBasil((s) => s.tickets);
  const tasks = useBasil((s) => s.tasks);
  const comments = useBasil((s) => s.comments);
  const feedback = useBasil((s) => s.feedback);
  const marks = useBasil((s) => s.marks);
  return useMemo(() => {
    const person = (who: Who) => personIn(people, who);
    const said = Map.groupBy([...comments, ...feedback], (x) => x.t);
    const seen = new Map(marks.map((m: Mark) => [m.id, m.seen]));
    const mine = person(me).id;
    return [
      ...tickets.filter((t) => t.who && person(t.who).id === mine).map((t) => ofTicket(t, said.get(t.id) ?? [], me, seen.get(t.id))),
      // A step belongs to its ticket and shows there.
      ...tasks.filter((t) => !t.t).map((t) => ofTask(t, me)),
      ...threads.map((t) => ofThread(t, (who) => person(who).first)),
    ].sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? 1 : -1));
  }, [threads, people, me, tickets, tasks, comments, feedback, marks]);
}
export const useUnread = () => useTodos().filter((t) => t.unread).length;

export const see = (t: Todo) => t.unread && mark(t.id, { seen: now() });
/** Marks something done, or not done after all, and returns a way to undo that. */
export function finish(t: Todo): () => void {
  if (t.kind === 'ticket') return moveTicket(t.ticket, t.done ? 'refine' : 'done');
  const set = (done: boolean) => (t.kind === 'task' ? patch('tasks', t.id, { done }) : (done ? archive : bringBack)(t.id));
  set(!t.done);
  return () => set(t.done);
}
