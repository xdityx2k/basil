// The simplest way to see the tickets: what each is called, who has it and when it is needed, under four plain headings.
import { memo, useState } from 'react';
import type { Ticket } from '../../../shared/model.ts';
import { useLevel } from '../data/store.ts';
import { feedbackOf, isWaiting, makeTicket, standingOf, useRounds } from '../data/work.ts';
import { go, nearly, press } from '../nav.ts';
import { AddLine, Avatar } from '../parts/basics.tsx';
import { Due } from '../parts/Due.tsx';
import { Symbol } from '../parts/icons.tsx';

const GROUPS = ['Needs a decision', 'Being designed', 'Not started', 'Handed off'] as const;
type Group = (typeof GROUPS)[number];
const groupOf = (t: Ticket): Group =>
  t.stage === 'done'
    ? 'Handed off'
    : t.stage === 'feedback'
      ? 'Needs a decision'
      : t.stage === 'brief' || isWaiting(t)
        ? 'Not started'
        : 'Being designed';
/** What is needed first comes first, and what has no date keeps the order it came in. */
const byDue = (a: Ticket, b: Ticket) => (a.due || '9').localeCompare(b.due || '9');

export function TicketList({ tickets, project }: { tickets: Ticket[]; project: string }) {
  const [closed, setClosed] = useState<Group[]>(['Handed off']);
  const mayAdd = useLevel('tickets') === 2;
  const groups = Map.groupBy(tickets, groupOf);
  const toggle = (g: Group) => setClosed(closed.includes(g) ? closed.filter((x) => x !== g) : [...closed, g]);
  return (
    <div className="plain">
      {mayAdd && <AddLine placeholder="New ticket" onAdd={(title) => makeTicket({ title, project })} />}
      {GROUPS.filter((g) => groups.has(g)).map((g) => (
        <section key={g}>
          <button type="button" className="plain-head" aria-expanded={!closed.includes(g)} onClick={() => toggle(g)}>
            {g}
            <span>{groups.get(g)!.length}</span>
            <Symbol name="next" size={13} />
          </button>
          {!closed.includes(g) &&
            groups
              .get(g)!
              .toSorted(byDue)
              .map((t) => <Row key={t.id} ticket={t} />)}
        </section>
      ))}
      {!tickets.length && <p className="empty pad">No tickets here.</p>}
    </div>
  );
}

const Row = memo(function Row({ ticket: t }: { ticket: Ticket }) {
  const latest = useRounds(t.id).at(-1);
  return (
    <button type="button" className="plain-row" {...nearly(t.id)} {...press(() => go(t.id))}>
      <Avatar who={isWaiting(t) ? '' : t.who} size={28} />
      <span className="grow one">{t.title}</span>
      {t.stage === 'feedback' && latest && <span className="mut nw">{standingOf(latest, true, feedbackOf(latest.id)).words}</span>}
      <Due ticket={t} />
    </button>
  );
});
