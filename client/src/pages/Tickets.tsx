import { Fragment, memo, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { STAGES, TEAMS, type Sprint, type TeamId, type Ticket } from '../../../shared/model.ts';
import { useWindowed } from '../data/look.ts';
import { usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { dayMonth, dayOf, daysBetween } from '../data/time.ts';
import { coverOf, inOrder, isWaiting, sprintsIn, useGoing, useProject, useRounds } from '../data/work.ts';
import { compose, go, press, useRoute } from '../nav.ts';
import {
  Avatar,
  Bar,
  Cycles,
  HealthMark,
  IconButton,
  Picture,
  plural,
  ProjectMark,
  Ring,
  Segments,
  StageBar,
  Tag,
  Tags,
  TeamName,
} from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Menu, MenuItem } from '../parts/overlay.tsx';
import { Due, PickedUpWord } from '../parts/PickedUp.tsx';
import { SprintSheet } from '../parts/SprintSheet.tsx';
import { TicketBoard } from './TicketBoard.tsx';

/** Which tickets: all of them, the ones in no sprint, or the ones in a sprint. */
type Scope = string;
type Group = 'stage' | 'project' | 'person';
interface View {
  scope: Scope;
  view: 'board' | 'list';
  group: Group;
  tag: string;
  who: string;
  from: TeamId | '';
  project: string;
  /** Only the ones nobody has picked up. */
  waiting: boolean;
}
const NO_FILTER = { tag: '', who: '', from: '', project: '', waiting: false } as const;
/** Kept while Basil is open, so coming back shows the same view. */
const useView = create<View>()(() => ({ scope: 'all', view: 'board', group: 'stage', ...NO_FILTER }));
function showTickets(change: Partial<View>) {
  useView.setState({ ...NO_FILTER, ...change });
  go('tickets');
}
export const showAll = () => showTickets({ scope: 'all' });
export const showWaiting = () => showTickets({ scope: 'all', waiting: true });
export const showSprint = (scope: string) => showTickets({ scope });

const GROUPS: { id: Group; name: string }[] = [
  { id: 'stage', name: 'Status' },
  { id: 'project', name: 'Project' },
  { id: 'person', name: 'Designer' },
];

export function Tickets() {
  const { scope, view, group, tag, who, from, project, waiting } = useView();
  const person = usePerson();
  const all = useBasil((s) => s.tickets);
  const sprints = useBasil((s) => s.sprints);
  const sprint = sprints.find((s) => s.id === scope);
  const windowed = useWindowed();
  const name = nameOf(scope, sprint);
  const inScope = sprint ? all.filter((t) => t.sprint === sprint.id) : scope === 'none' ? all.filter((t) => !t.sprint) : all;
  const shown = inScope
    .filter(
      (t) =>
        (!tag || t.tags?.includes(tag)) &&
        (!who || person(t.who).id === who) &&
        (!from || (t.from ?? 'design') === from) &&
        (!project || t.project === project) &&
        (!waiting || isWaiting(t)),
    )
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const stages = STAGES.map((s) => ({ ...s, tickets: shown.filter((t) => t.stage === s.id) }));
  const empty = inScope.length ? 'No tickets match.' : sprint ? 'Nothing in this sprint yet.' : 'No tickets here yet.';
  return (
    <>
      <Bar start={windowed ? <h1>{name}</h1> : <ScopeMenu name={name} />}>
        <Filter />
        {view === 'list' && (
          <Menu
            end
            label="Group by"
            button={
              <>
                <span className="mut">By</span>
                {GROUPS.find((g) => g.id === group)!.name.toLowerCase()}
              </>
            }
          >
            {(close) => (
              <ul>
                {GROUPS.map((g) => (
                  <MenuItem key={g.id} on={g.id === group} onClick={() => (useView.setState({ group: g.id }), close())}>
                    {g.name}
                  </MenuItem>
                ))}
              </ul>
            )}
          </Menu>
        )}
        <Segments
          label="View"
          value={view}
          options={[
            { id: 'board', name: 'Board', icon: 'board' },
            { id: 'list', name: 'List', icon: 'list' },
          ]}
          onChange={(v) => useView.setState({ view: v })}
        />
      </Bar>
      {sprint && <SprintHead key={sprint.id} sprint={sprint} tickets={inScope} />}
      <div className="body">
        {view === 'board' ? (
          <TicketBoard stages={stages} sprint={sprint?.id ?? ''} />
        ) : (
          <div className="rows">
            {group === 'stage' ? (
              stages.map((s) => <Rows key={s.id} mark={<Ring stage={s.id} />} name={s.name} tickets={s.tickets} />)
            ) : group === 'project' ? (
              <ByProject tickets={shown} />
            ) : (
              [...Map.groupBy(shown, (t) => (isWaiting(t) ? '' : person(t.who).id))].map(([id, tickets]) => (
                <Rows key={id} mark={<Avatar who={id} size={22} />} name={id ? person(id).name : 'Not picked up'} tickets={tickets} />
              ))
            )}
            {!shown.length && <p className="empty pad">{empty}</p>}
          </div>
        )}
      </div>
    </>
  );
}

/* Projects and sprints */
const MAKE = [
  { kind: 'project', name: 'New project' },
  { kind: 'sprint', name: 'New sprint' },
] as const;
const nameOf = (scope: Scope, sprint?: Sprint) => sprint?.name ?? (scope === 'none' ? 'Not in a sprint' : 'All tickets');

/** Everything tickets can be in, to pick from: a list beside them in a window, a menu where there is less room. */
export function Places({ onPick }: { onPick?: () => void }) {
  const { page, rest } = useRoute();
  const scope = useView((s) => s.scope);
  const sprints = useBasil((s) => s.sprints);
  const mayMake = useLevel('tickets') === 2;
  const projects = useBasil((s) => s.projects).filter((p) => !p.done);
  // One in a finished project would be nowhere to be found otherwise.
  const alone = inOrder(sprints.filter((s) => !projects.some((p) => p.id === s.project)));
  const today = dayOf();
  const word = (s: Sprint) => (s.to < today ? 'Ended' : s.from <= today ? 'Now' : dayMonth(s.from));
  const pick = (next: Scope) => () => {
    useView.setState({ scope: next });
    go('tickets');
    onPick?.();
  };
  const isOn = (id: Scope) => page === 'tickets' && scope === id;
  const item = (s: Sprint, nested: boolean) => (
    <MenuItem key={s.id} nested={nested} on={isOn(s.id)} onClick={pick(s.id)}>
      <Symbol name="sprint" size={16} />
      <span className="one">{s.name}</span>
      <span className="mut when">{word(s)}</span>
    </MenuItem>
  );
  return (
    <>
      <ul>
        <MenuItem on={isOn('all')} onClick={pick('all')}>
          <Symbol name="ticket" size={16} />
          All tickets
        </MenuItem>
        {sprints.length > 0 && (
          <MenuItem on={isOn('none')} onClick={pick('none')}>
            <Symbol name="page" size={16} />
            Not in a sprint
          </MenuItem>
        )}
      </ul>
      {projects.length > 0 && <h3>Projects</h3>}
      <ul>
        {projects.map((p) => (
          <Fragment key={p.id}>
            <MenuItem on={page === 'projects' && rest === p.id} onClick={() => (go(`projects/${p.id}`), onPick?.())}>
              <ProjectMark project={p} />
              <span className="one">{p.name}</span>
            </MenuItem>
            {sprintsIn(sprints, p.id)
              .toReversed()
              .map((s) => item(s, true))}
          </Fragment>
        ))}
      </ul>
      {alone.length > 0 && <h3>Sprints</h3>}
      <ul>{alone.toReversed().map((s) => item(s, false))}</ul>
      {mayMake && (
        <ul className="last">
          {MAKE.map(({ kind, name }) => (
            <MenuItem key={kind} onClick={() => (onPick?.(), compose({ kind }))}>
              <Symbol name="plus" size={16} />
              {name}
            </MenuItem>
          ))}
        </ul>
      )}
    </>
  );
}
const ScopeMenu = ({ name }: { name: string }) => (
  <Menu
    className="title-menu"
    label={`Showing ${name}`}
    button={
      <>
        <h1>{name}</h1>
        <Symbol name="down" size={14} />
      </>
    }
  >
    {(close) => <Places onPick={close} />}
  </Menu>
);
/** "Starts in 3 days", "5 days left", "Ended 2 Jan". */
export function sprintWord(s: Sprint, today = dayOf()) {
  if (s.from > today) return `Starts in ${plural(daysBetween(today, s.from), 'day')}`;
  if (s.to < today) return `Ended ${dayMonth(s.to)}`;
  const left = daysBetween(today, s.to);
  return left ? `${plural(left, 'day')} left` : 'Last day';
}
function SprintHead({ sprint, tickets }: { sprint: Sprint; tickets: Ticket[] }) {
  const [editing, setEditing] = useState(false);
  const mayChange = useLevel('tickets') === 2;
  const project = useProject(sprint.project);
  const done = tickets.filter((t) => t.stage === 'done').length;
  return (
    <div className="sprint">
      {project && (
        <button type="button" className="chip" title="Open the project" {...press(() => go(`projects/${project.id}`))}>
          <ProjectMark project={project} />
          {project.name}
        </button>
      )}
      <p className="grow">
        {sprint.goal && <b>{sprint.goal}</b>}
        <span className="mut">
          {dayMonth(sprint.from)} to {dayMonth(sprint.to)}, {sprintWord(sprint).toLowerCase()}
        </span>
      </p>
      <StageBar tickets={tickets} />
      <span className="mut nw">
        {done} of {tickets.length} done
      </span>
      {mayChange && <IconButton icon="edit" size={16} label="Change sprint" onClick={() => setEditing(true)} />}
      {editing && <SprintSheet sprint={sprint} onDone={() => setEditing(false)} />}
    </div>
  );
}

/* The list */
function ByProject({ tickets }: { tickets: Ticket[] }) {
  const projects = useBasil((s) => s.projects);
  const groups = Map.groupBy(tickets, (t) => projects.find((p) => p.id === t.project));
  return [...projects, undefined].map((p) => (
    <Rows key={p?.id ?? ''} mark={<ProjectMark project={p} />} name={p?.name ?? 'No project'} tickets={groups.get(p) ?? []} />
  ));
}
function Rows({ mark, name, tickets }: { mark: ReactNode; name: string; tickets: Ticket[] }) {
  if (!tickets.length) return null;
  return (
    <section>
      <header>
        {mark}
        <b>{name}</b>
        <span className="mut">{tickets.length}</span>
      </header>
      {tickets.map((t) => (
        <Line key={t.id} ticket={t} />
      ))}
    </section>
  );
}
export const Line = memo(function Line({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  const going = useGoing()(t);
  return (
    <button type="button" className="line" {...press(() => go(t.id))}>
      <Ring stage={t.stage} />
      <span className="mut no">{t.no}</span>
      <Picture round={coverOf(rounds)} phone={t.phone} className="mini" />
      <b className="grow">{t.title}</b>
      <Tags ids={t.tags} />
      <Cycles rounds={rounds} />
      {t.stage !== 'done' && going && <HealthMark health={going.health} />}
      <Due ticket={t} />
      <span className="by">
        <TeamName id={t.from} />
      </span>
      <span className="rd">
        <PickedUpWord ticket={t} />
      </span>
      <Avatar who={isWaiting(t) ? '' : t.who} size={22} />
    </button>
  );
});

/** One button for every way to narrow the list. What is on shows as chips you can remove. */
function Filter() {
  const { tag, who, from, project, waiting } = useView();
  const projects = useBasil((s) => s.projects);
  const chosen = projects.find((p) => p.id === project);
  const tags = useBasil((s) => s.tags);
  const people = useBasil((s) => s.people);
  const person = usePerson();
  const active = tags.find((t) => t.id === tag);
  const set = useView.setState;
  return (
    <>
      {waiting && (
        <Chosen name="Not picked up" onRemove={() => set({ waiting: false })}>
          Not picked up
        </Chosen>
      )}
      {from && (
        <Chosen name={from} onRemove={() => set({ from: '' })}>
          <TeamName id={from} />
        </Chosen>
      )}
      {chosen && (
        <Chosen name={chosen.name} onRemove={() => set({ project: '' })}>
          <ProjectMark project={chosen} />
          {chosen.name}
        </Chosen>
      )}
      {who && (
        <Chosen name={person(who).name} onRemove={() => set({ who: '' })}>
          <Avatar who={who} size={20} />
          {person(who).first}
        </Chosen>
      )}
      {active && (
        <Chosen name={active.name} onRemove={() => set({ tag: '' })}>
          <Tag tag={active} />
        </Chosen>
      )}
      <Menu className="ib" label="Filter" end button={<Symbol name="filter" />}>
        {(close) => {
          const pick = (change: Partial<View>) => () => {
            set(change);
            close();
          };
          return (
            <div className="scr">
              <ul>
                <MenuItem on={waiting} onClick={pick({ waiting: !waiting })}>
                  <Avatar who="" size={22} />
                  Not picked up
                </MenuItem>
              </ul>
              {projects.length > 0 && <h3>Project</h3>}
              <ul>
                {projects.map((p) => (
                  <MenuItem key={p.id} on={p.id === project} onClick={pick({ project: p.id === project ? '' : p.id })}>
                    <ProjectMark project={p} />
                    {p.name}
                  </MenuItem>
                ))}
              </ul>
              <h3>Designer</h3>
              <ul>
                {people.map((p) => (
                  <MenuItem key={p.id} on={p.id === who} onClick={pick({ who: p.id === who ? '' : p.id })}>
                    <Avatar who={p.id} size={22} />
                    {person(p.id).name}
                  </MenuItem>
                ))}
              </ul>
              <h3>Asked by</h3>
              <ul>
                {TEAMS.map((t) => (
                  <MenuItem key={t.id} on={t.id === from} onClick={pick({ from: t.id === from ? '' : t.id })}>
                    <TeamName id={t.id} />
                  </MenuItem>
                ))}
              </ul>
              {tags.length > 0 && <h3>Tag</h3>}
              <ul>
                {tags.map((t) => (
                  <MenuItem key={t.id} on={t.id === tag} onClick={pick({ tag: t.id === tag ? '' : t.id })}>
                    <Tag tag={t} />
                  </MenuItem>
                ))}
              </ul>
            </div>
          );
        }}
      </Menu>
    </>
  );
}
const Chosen = ({ name, onRemove, children }: { name: string; onRemove: () => void; children: ReactNode }) => (
  <button type="button" className="chip" aria-label={`Stop showing only ${name}`} onClick={onRemove}>
    {children}
    <Symbol name="x" size={13} />
  </button>
);
