// How messages make threads: a conversation between people, or one thing that came in from outside.
import type { Letter, Mark, Message, Who } from '../../../shared/model.ts';

export interface Thread {
  id: string;
  /** Oldest first. Empty for something that came in from outside. */
  letters: Letter[];
  /** What came in from outside. */
  message?: Message;
  /** Everyone in it but you. */
  people: Who[];
  subject: string;
  text: string;
  /** Who wrote last. */
  who: Who;
  at: string;
  time: string;
  unread: boolean;
  archived: boolean;
  star: boolean;
}

/** WhatsApp pastes know only the time of day, so they are placed by when they were added. */
const cameAt = (m: Message) => m.at || (m.order > 1e11 ? new Date(m.order).toISOString() : '');

function fromLetters(id: string, letters: Letter[], me: Who, mark?: Mark): Thread {
  const last = letters.at(-1)!;
  const theirs = letters.findLast((l) => l.who !== me);
  return {
    id,
    letters,
    people: last.people.filter((p) => p !== me),
    subject: letters.find((l) => l.subject)?.subject ?? '',
    text: last.text,
    who: last.who,
    at: last.at,
    time: last.at,
    unread: !!theirs && theirs.at > (mark?.seen ?? ''),
    archived: last.at <= (mark?.done ?? ''),
    star: !!mark?.star,
  };
}
function fromOutside(m: Message, mark?: Mark): Thread {
  const at = cameAt(m);
  return {
    id: m.id,
    letters: [],
    message: m,
    people: [m.who],
    subject: '',
    text: m.text,
    who: m.who,
    at,
    time: at || m.time || '',
    unread: !mark?.seen && !m.made,
    archived: !!mark?.done || !!m.made,
    star: !!mark?.star,
  };
}
export function threadsOf(letters: Letter[], messages: Message[], marks: Mark[], me: Who): Thread[] {
  const marked = new Map(marks.map((m) => [m.id, m]));
  const chats = Map.groupBy(
    letters.filter((l) => l.people.includes(me)).toSorted((a, b) => (a.at < b.at ? -1 : 1)),
    (l) => l.chat,
  );
  return [
    ...[...chats].map(([id, list]) => fromLetters(id, list, me, marked.get(id))),
    ...messages.toSorted((a, b) => b.order - a.order).map((m) => fromOutside(m, marked.get(m.id))),
  ].sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? 1 : -1));
}
