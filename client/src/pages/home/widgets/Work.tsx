// The widgets that show your work and the team's. Each opens the app it belongs to.
import type { ReactNode } from 'react';
import { stageOf, TEAM_BOARD, type Ticket } from '../../../../../shared/model.ts';
import { PAPERS } from '../../../data/board.ts';
import { useThreads } from '../../../data/inbox.ts';
import { usePerson } from '../../../data/people.ts';
import { patch, useBasil } from '../../../data/store.ts';
import { dayAway, dayOf, daysBetween } from '../../../data/time.ts';
import { addTask, coverOf, isActive, roundsOf, sprintsNow, useGoing } from '../../../data/work.ts';
import { go, toast } from '../../../nav.ts';
import { AddLine, Check, Cycles, HealthMark, Picture, plural, ProjectMark, Ring, StageBar } from '../../../parts/basics.tsx';
import type { BodyProps } from '../kinds.tsx';

const Title = ({ to, children }: { to: string; children: ReactNode }) => (
  <h2>
    <button type="button" onClick={() => go(to)}>
      {children}
    </button>
  </h2>
);
const Nothing = ({ children }: { children: ReactNode }) => <p className="nothing mut">{children}</p>;

export function DateWidget() {
  const day = dayOf();
  const due = useBasil((s) => s.tickets).filter((t) => t.due === day && t.stage !== 'done').length;
  const d = new Date();
  return (
    <button type="button" className="fill date" onClick={() => go('today')}>
      <span className="red">{d.toLocaleDateString('en-GB', { weekday: 'long' })}</span>
      <b>{d.getDate()}</b>
      <span className="mut">{due ? `${plural(due, 'ticket')} due` : d.toLocaleDateString('en-GB', { month: 'long' })}</span>
    </button>
  );
}

export function TasksWidget({ size }: BodyProps) {
  const open = useBasil((s) => s.tasks)
    .filter((t) => !t.done)
    .sort((a, b) => b.order - a.order);
  const finish = (id: string) => {
    patch('tasks', id, { done: true });
    toast('Done', 'Undo', () => patch('tasks', id, { done: false }));
  };
  return (
    <>
      <Title to="today">
        My tasks <span className="mut">{open.length || ''}</span>
      </Title>
      <ul className="lines">
        {open.slice(0, size === 'l' ? 6 : 2).map((t) => (
          <li key={t.id}>
            <Check label={t.text} onClick={() => finish(t.id)} />
            <span className="one grow">{t.text}</span>
          </li>
        ))}
      </ul>
      {!open.length && <Nothing>All clear.</Nothing>}
      {size === 'l' && <AddLine placeholder="Add a task" onAdd={(text) => addTask(text)} />}
    </>
  );
}

const TicketLine = ({ ticket: t, children }: { ticket: Ticket; children: ReactNode }) => (
  <li>
    <button type="button" onClick={() => go(t.id)}>
      <Ring stage={t.stage} size={16} />
      <span className="one grow">{t.title}</span>
      {children}
    </button>
  </li>
);
export function MineWidget({ size }: BodyProps) {
  const person = usePerson();
  const me = person(useBasil((s) => s.me)).id;
  const mine = useBasil((s) => s.tickets).filter((t) => isActive(t) && person(t.who).id === me);
  return (
    <>
      <Title to="tickets">You’re working on</Title>
      <ul className="lines">
        {mine.slice(0, size === 'l' ? 7 : 2).map((t) => (
          <TicketLine key={t.id} ticket={t}>
            <Cycles rounds={roundsOf(t.id)} />
            <span className="mut nw">{stageOf(t.stage).name}</span>
          </TicketLine>
        ))}
      </ul>
      {!mine.length && <Nothing>Nothing picked up yet.</Nothing>}
    </>
  );
}

export function ReviewWidget({ size }: BodyProps) {
  useBasil((s) => s.rounds);
  const waiting = useBasil((s) => s.tickets).filter((t) => t.stage === 'feedback');
  if (!waiting.length)
    return (
      <>
        <Title to="tickets">In review</Title>
        <Nothing>No design is waiting for feedback.</Nothing>
      </>
    );
  return (
    <ul className="covers">
      {waiting.slice(0, size === 'l' ? 4 : 2).map((t) => (
        <li key={t.id}>
          <button type="button" onClick={() => go(t.id)}>
            <Picture round={coverOf(roundsOf(t.id))} phone={t.phone} />
            <span className="one">{t.title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SprintWidget({ size }: BodyProps) {
  const sprint = sprintsNow(useBasil((s) => s.sprints))[0];
  const tickets = useBasil((s) => s.tickets).filter((t) => sprint && t.sprint === sprint.id);
  if (!sprint)
    return (
      <>
        <Title to="tickets">Sprint</Title>
        <Nothing>No sprint right now.</Nothing>
      </>
    );
  const done = tickets.filter((t) => t.stage === 'done').length;
  const left = daysBetween(dayOf(), sprint.to);
  return (
    <button type="button" className="fill sprint-w" onClick={() => go('tickets')}>
      <span className="row">
        <b className="grow one">{sprint.name}</b>
        {size === 'm' && <span className="mut nw">{left ? `${plural(left, 'day')} left` : 'Last day'}</span>}
      </span>
      <span className="big">
        {done} <small>of {tickets.length} done</small>
      </span>
      <StageBar tickets={tickets} />
    </button>
  );
}

export function ProjectsWidget({ size }: BodyProps) {
  const going = useGoing();
  const tickets = useBasil((s) => s.tickets);
  const open = useBasil((s) => s.projects).filter((p) => !p.done);
  return (
    <>
      <Title to="team">Projects</Title>
      <ul className="lines">
        {open.slice(0, size === 'l' ? 7 : 2).map((p) => {
          const g = going(p);
          const own = tickets.filter((t) => t.project === p.id);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => go(`projects/${p.id}`)}>
                <ProjectMark project={p} />
                <span className="one grow">{p.name}</span>
                {g ? (
                  <HealthMark health={g.health} />
                ) : (
                  <span className="mut nw">{p.due ? dayAway(p.due) : plural(own.length, 'ticket')}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {!open.length && <Nothing>No projects yet.</Nothing>}
    </>
  );
}

export function InboxWidget() {
  const waiting = useThreads().filter((t) => t.unread && !t.archived);
  const last = waiting[0];
  const person = usePerson();
  return (
    <button type="button" className="fill inbox-w" onClick={() => go(last ? `inbox/${last.id}` : 'inbox')}>
      <span className="big">
        {waiting.length} <small>new</small>
      </span>
      {last ? (
        <span className="says">
          <b className="one">{person(last.who).first}</b>
          <span className="mut">{last.text || 'Shared something with you'}</span>
        </span>
      ) : (
        <span className="mut">You’re all caught up.</span>
      )}
    </button>
  );
}

export function BoardWidget({ size }: BodyProps) {
  const notes = useBasil((s) => s.items)
    .filter((i) => i.kind === 'note' && i.text && (i.b ?? TEAM_BOARD.id) === TEAM_BOARD.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, size === 's' ? 2 : 4);
  return (
    <button type="button" className="fill postits" aria-label="Open the team board" onClick={() => go('notes')}>
      {notes.map((n) => (
        <span key={n.id} style={{ background: PAPERS[n.c ?? 0] }}>
          {n.text}
        </span>
      ))}
      {!notes.length && <span className="mut">Nothing on the board yet.</span>}
    </button>
  );
}
