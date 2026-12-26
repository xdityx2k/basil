// What the whole team is working on: the sprint, every project, what is going through revisions, and who has what.
// It shows how the work is going, not how much anyone does.
import { create } from 'zustand';
import { pickedAt, type Project, type Ticket } from '../../../shared/model.ts';
import { isDesigner, usePerson } from '../data/people.ts';
import { warm } from '../data/pictures.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { ago, dayMonth, shortDate, span } from '../data/time.ts';
import { coverOf, isActive, isWaiting, roundsOf, sprintNow, turnsOf, useFeedback, useGoing, useRounds } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { Avatar, Avatars, Bar, cx, HealthMark, Picture, plural, ProjectMark, Ring, Segments, StageBar } from '../parts/basics.tsx';
import { PickUpButton } from '../parts/PickedUp.tsx';
import { showSprint, sprintWord } from './Tickets.tsx';
import { Timeline, TimelineControls } from './Timeline.tsx';

const useView = create<{ view: 'now' | 'time' }>()(() => ({ view: 'now' }));

export function Overview({ hour }: { hour: number }) {
  const { view } = useView();
  return (
    <>
      <Bar title="Overview">
        {view === 'time' && <TimelineControls />}
        <Segments
          label="View"
          value={view}
          options={[
            { id: 'now', name: 'Now' },
            { id: 'time', name: 'Timeline' },
          ]}
          onChange={(v) => useView.setState({ view: v })}
        />
      </Bar>
      <div className="body">
        <div className="page wide">{view === 'time' ? <Timeline hour={hour} /> : <Now />}</div>
      </div>
    </>
  );
}

function Now() {
  const tickets = useBasil((s) => s.tickets);
  const projects = useBasil((s) => s.projects).filter((p) => !p.done);
  const waiting = tickets.filter(isWaiting);
  const revising = tickets
    .filter((t) => t.stage !== 'done' && roundsOf(t.id).length > 0)
    .sort((a, b) => roundsOf(b.id).length - roundsOf(a.id).length);
  return (
    <div className="over-v">
      <SprintCard tickets={tickets} />
      <section>
        <h2>Projects</h2>
        <ul className="ov-projects">
          {projects.map((p) => (
            <ProjectRow key={p.id} project={p} tickets={tickets.filter((t) => t.project === p.id)} />
          ))}
        </ul>
      </section>
      {revising.length > 0 && (
        <section>
          <h2>
            Going through revisions <span className="mut">{revising.length}</span>
          </h2>
          <div className="revising">
            {revising.map((t) => (
              <Revising key={t.id} ticket={t} />
            ))}
          </div>
        </section>
      )}
      <section>
        <h2>Who’s on what</h2>
        <WhoHasWhat tickets={tickets.filter(isActive)} />
      </section>
      {waiting.length > 0 && <Waiting tickets={waiting} />}
    </div>
  );
}

function SprintCard({ tickets }: { tickets: Ticket[] }) {
  const sprint = useBasil((s) => sprintNow(s.sprints));
  if (!sprint) return null;
  const own = tickets.filter((t) => t.sprint === sprint.id);
  const done = own.filter((t) => t.stage === 'done').length;
  return (
    <button type="button" className="sprintcard" {...press(() => showSprint(sprint.id))}>
      <span className="row">
        <span className="grow">
          <span className="mut">
            {sprint.name}, {dayMonth(sprint.from)} to {dayMonth(sprint.to)}
          </span>
          <b className="hello">{sprint.goal || sprint.name}</b>
        </span>
        <span className="num">
          <b>
            {done}
            <small>/{own.length}</small>
          </b>
          <span className="mut">done, {sprintWord(sprint).toLowerCase()}</span>
        </span>
      </span>
      <StageBar tickets={own} names />
    </button>
  );
}

function ProjectRow({ project: p, tickets }: { project: Project; tickets: Ticket[] }) {
  const person = usePerson();
  const going = useGoing()(p);
  const rounds = tickets.reduce((n, t) => n + roundsOf(t.id).length, 0);
  return (
    <li>
      <button type="button" {...press(() => go(`projects/${p.id}`))}>
        <span className="who-p">
          <ProjectMark project={p} />
          <b className="one">{p.name}</b>
          {p.due && <span className="mut nw">{shortDate(p.due)}</span>}
        </span>
        <span className="says">
          {going ? <HealthMark health={going.health} /> : <span className="mut">No update yet</span>}
          {going?.update && (
            <span className="mut one" title={going.update.text}>
              {person(going.update.who).first}: {going.update.text}
            </span>
          )}
        </span>
        <StageBar tickets={tickets} />
        <span className="mut nw cnt">
          {plural(tickets.length, 'ticket')}, {plural(rounds, 'round')}
        </span>
        <Avatars who={p.team} size={24} most={4} />
      </button>
    </li>
  );
}

const TURN = { changed: 'Changed', asked: 'Changes asked', open: 'Getting feedback', approved: 'Approved' } as const;
function Revising({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  const project = useBasil((s) => s.projects.find((p) => p.id === t.project));
  const person = usePerson();
  const last = rounds.at(-1)!;
  const turns = turnsOf(rounds);
  const toDecide = useFeedback(last.id).filter((f) => f.ok == null).length;
  return (
    <button type="button" className="revise" onPointerEnter={() => warm(last)} {...press(() => go(`${t.id}~${rounds.length}`))}>
      <Picture round={coverOf(rounds)} phone={t.phone} />
      <span className="cap">
        <span className="mut row tight">
          <ProjectMark project={project} />
          <span className="one">{project?.name ?? 'No project'}</span>
        </span>
        <b className="two-l">{t.title}</b>
        <span className="track-r" aria-hidden="true">
          {turns.slice(-8).map((turn, i) => (
            <i key={i} className={turn} title={`Round ${Math.max(0, turns.length - 8) + i + 1}: ${TURN[turn].toLowerCase()}`} />
          ))}
        </span>
        <span className="row tight">
          <span className="grow">
            Round {rounds.length}
            <span className="mut">
              , {toDecide ? `${toDecide} to decide` : TURN[turns.at(-1)!].toLowerCase()}, {ago(last.at)}
            </span>
          </span>
          <Avatar who={t.who} size={22} />
        </span>
        <span className="vh">by {person(t.who).name}</span>
      </span>
    </button>
  );
}

function WhoHasWhat({ tickets }: { tickets: Ticket[] }) {
  const people = useBasil((s) => s.people);
  const person = usePerson();
  const going = useGoing();
  const byPerson = Map.groupBy(tickets, (t) => person(t.who).id);
  const ids = [...new Set([...people.filter(isDesigner).map((p) => p.id), ...byPerson.keys()])];
  return (
    <div className="whos">
      {ids.map((id) => (
        <div key={id}>
          <header>
            <Avatar who={id} size={30} />
            <b>{person(id).first}</b>
          </header>
          <ul>
            {(byPerson.get(id) ?? []).map((t) => {
              const g = going(t);
              return (
                <li key={t.id}>
                  <button type="button" {...press(() => go(t.id))}>
                    <Ring stage={t.stage} />
                    <span className="one grow">{t.title}</span>
                    {g && g.health !== 'good' && <HealthMark health={g.health} />}
                    <time className="mut nw" title={`On it for ${span(pickedAt(t))}`}>
                      {ago(pickedAt(t))}
                    </time>
                  </button>
                </li>
              );
            })}
            {!byPerson.has(id) && <li className="mut none-yet">Nothing picked up right now</li>}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Waiting({ tickets }: { tickets: Ticket[] }) {
  const mayPickUp = useLevel('tickets') === 2;
  return (
    <section>
      <h2>Not picked up</h2>
      <ul className="list">
        {tickets
          .toSorted((a, b) => (a.at < b.at ? -1 : 1))
          .map((t) => (
            <li key={t.id}>
              <button type="button" className={cx('tx', 'one')} {...press(() => go(t.id))}>
                {t.title}
              </button>
              <span className="mut nw">waiting {span(t.at)}</span>
              <span className="grow" />
              {mayPickUp && <PickUpButton ticket={t} small />}
            </li>
          ))}
      </ul>
    </section>
  );
}
