// One project: what it is for, who is on it, and its tickets, sprint by sprint.
import { useState } from 'react';
import { TEAM_BOARD, type Project, type Sprint, type Ticket } from '../../../shared/model.ts';
import { addBoard, useBoards } from '../data/board.ts';
import { patch, useBasil, useLevel } from '../data/store.ts';
import { dayMonth, dayOf, daysBetween } from '../data/time.ts';
import { isActive, removeProject, sprintsIn, useGoing } from '../data/work.ts';
import { compose, go, toast } from '../nav.ts';
import { Bar, cx, HealthMark, IconButton, plural, Progress, ProjectMark } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { DuePicker } from '../parts/Calendar.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { PeoplePicker } from '../parts/pickers.tsx';
import { SprintSheet } from '../parts/SprintSheet.tsx';
import { Editable } from '../parts/text.tsx';
import { ProjectThread } from '../thread/ProjectThread.tsx';
import { byStage, TeamMap } from './TeamMap.tsx';
import { Line } from './Tickets.tsx';

const COLOURS = [1, 2, 3, 4, 5, 6, 7];

export function ProjectPage({ project: p }: { project: Project }) {
  const tickets = useBasil((s) => s.tickets).filter((t) => t.project === p.id);
  const sprints = sprintsIn(
    useBasil((s) => s.sprints),
    p.id,
  );
  const boards = useBoards().filter((b) => b.board.project === p.id);
  const mayChange = useLevel('tickets') === 2;
  const mayMakeBoard = useLevel('board') === 2;
  const going = useGoing()(p);
  const save = (change: Partial<Project>) => patch('projects', p.id, change);
  const remove = () => {
    const undo = removeProject(p);
    go('projects');
    toast(`${p.name} deleted. Its sprints and tickets are still there.`, 'Undo', undo);
  };
  const newBoard = () => go(`notes/${addBoard({ name: p.name, project: p.id, open: TEAM_BOARD.open }).id}`);
  const loose = tickets.filter((t) => !sprints.some((s) => s.id === t.sprint));
  return (
    <>
      <Bar title={<ProjectMark project={p} />} onBack={() => go('projects')}>
        {mayChange && (
          <>
            <button type="button" className="btn" onClick={() => compose({ kind: 'sprint', project: p.id })}>
              New sprint
            </button>
            <button type="button" className="btn" onClick={() => compose({ kind: 'ticket', project: p.id })}>
              New ticket
            </button>
            <Menu className="ib" label="More" end button={<Dots />}>
              {(close) => (
                <>
                  <div className="dots">
                    {COLOURS.map((c) => (
                      <button
                        type="button"
                        key={c}
                        className={cx(`c${c}`, c === p.c && 'on')}
                        aria-label={`Colour ${c}`}
                        aria-pressed={c === p.c}
                        onClick={() => save({ c })}
                      />
                    ))}
                  </div>
                  <ul>
                    {mayMakeBoard && <MenuItem onClick={newBoard}>New board</MenuItem>}
                    <MenuItem onClick={() => (save({ done: !p.done }), close())}>{p.done ? 'Open again' : 'Mark as finished'}</MenuItem>
                    <MenuItem red onClick={remove}>
                      Delete project
                    </MenuItem>
                  </ul>
                </>
              )}
            </Menu>
          </>
        )}
      </Bar>
      <div className="body">
        <article className="page tk">
          <fieldset disabled={!mayChange}>
            <Editable className="h-title" label="Name" value={p.name} onSave={(name) => save({ name })} />
            <div className="facts">
              <PeoplePicker value={p.team} disabled={!mayChange} onChange={(team) => save({ team })} />
              <DuePicker value={p.due} onChange={(due) => save({ due })} />
              {boards.map(({ board }) => (
                <button type="button" key={board.id} className="chip" onClick={() => go(`notes/${board.id}`)}>
                  <Symbol name="note" size={16} />
                  {board.name}
                </button>
              ))}
              {going && <HealthMark health={going.health} />}
              <span className="grow" />
              <Progress tickets={tickets} />
            </div>
            <Editable
              multiline
              className="lead"
              label="About"
              placeholder="What is this project for?"
              value={p.about}
              onSave={(about) => save({ about })}
            />
          </fieldset>
          {tickets.some(isActive) && (
            <section className="batch">
              <header>
                <h2>Who’s on it</h2>
              </header>
              <TeamMap tickets={tickets} people={p.team} columns={byStage.filter((c) => tickets.some(c.has))} />
            </section>
          )}
          {sprints.map((s) => (
            <SprintSection key={s.id} sprint={s} tickets={tickets.filter((t) => t.sprint === s.id)} mayChange={mayChange} />
          ))}
          {(loose.length > 0 || !sprints.length) && (
            <section className="batch">
              <header>
                <h2>{sprints.length ? 'Everything else' : 'Tickets'}</h2>
              </header>
              <Lines tickets={loose} />
            </section>
          )}
          <ProjectThread project={p.id} />
        </article>
      </div>
    </>
  );
}

/** What is being worked on first, what is finished last. */
const rank = (t: Ticket) => (t.stage === 'done' ? 2 : isActive(t) ? 0 : 1);
const Lines = ({ tickets }: { tickets: Ticket[] }) =>
  tickets.length ? (
    tickets.toSorted((a, b) => rank(a) - rank(b)).map((t) => <Line key={t.id} ticket={t} inProject />)
  ) : (
    <p className="empty">No tickets yet.</p>
  );

/** "Starts in 3 days", "5 days left", "Ended 2 Jan". */
function sprintWord(s: Sprint, today = dayOf()) {
  if (s.from > today) return `Starts in ${plural(daysBetween(today, s.from), 'day')}`;
  if (s.to < today) return `Ended ${dayMonth(s.to)}`;
  const left = daysBetween(today, s.to);
  return left ? `${plural(left, 'day')} left` : 'Last day';
}
function SprintSection({ sprint: s, tickets, mayChange }: { sprint: Sprint; tickets: Ticket[]; mayChange: boolean }) {
  const [editing, setEditing] = useState(false);
  return (
    <section className="batch">
      <header>
        <h2>{s.name}</h2>
        <span className="mut grow">{sprintWord(s)}</span>
        {mayChange && (
          <>
            <IconButton icon="edit" size={16} label={`Change ${s.name}`} onClick={() => setEditing(true)} />
            <IconButton icon="plus" size={17} label={`New ticket in ${s.name}`} onClick={() => compose({ kind: 'ticket', sprint: s.id })} />
          </>
        )}
      </header>
      {s.goal && <p className="mut">{s.goal}</p>}
      <Lines tickets={tickets} />
      {editing && <SprintSheet sprint={s} onDone={() => setEditing(false)} />}
    </section>
  );
}
