// One project: what it is for, who is on it, its tickets and its boards.
import { TEAM_BOARD, type Project, type Sprint, type Ticket } from '../../../shared/model.ts';
import { addBoard, useBoards } from '../data/board.ts';
import { patch, useBasil, useLevel } from '../data/store.ts';
import { isActive, removeProject, sprintsIn, useGoing } from '../data/work.ts';
import { compose, go, press, toast } from '../nav.ts';
import { Activity } from '../parts/Activity.tsx';
import { Bar, cx, HealthMark, IconButton, ProjectMark, StageBar } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { DuePicker, PeoplePicker } from '../parts/pickers.tsx';
import { Editable } from '../parts/text.tsx';
import { BoardSketch } from './board/Sketch.tsx';
import { Prop } from './Ticket.tsx';
import { Line, showSprint, sprintWord } from './Tickets.tsx';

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
    go('tickets');
    toast(`${p.name} deleted. Its sprints and tickets are still there.`, 'Undo', undo);
  };
  const loose = tickets.filter((t) => !sprints.some((s) => s.id === t.sprint));
  return (
    <>
      <Bar
        onBack={() => go('tickets')}
        start={
          <span className="row tight">
            <ProjectMark project={p} />
            <h1>{p.name}</h1>
          </span>
        }
      >
        {mayChange && (
          <>
            <button type="button" className="btn pri" onClick={() => compose({ kind: 'ticket', project: p.id })}>
              New ticket
            </button>
            <Menu className="ib" label="More" end button={<Dots />}>
              {(close) => (
                <ul>
                  <MenuItem onClick={() => (close(), compose({ kind: 'sprint', project: p.id }))}>New sprint</MenuItem>
                  <MenuItem onClick={() => (save({ done: !p.done }), close())}>{p.done ? 'Open again' : 'Mark as finished'}</MenuItem>
                  <MenuItem red onClick={remove}>
                    Delete project
                  </MenuItem>
                </ul>
              )}
            </Menu>
          </>
        )}
      </Bar>
      <div className="body">
        <div className="page tk">
          <fieldset disabled={!mayChange} className="tk-top">
            <Editable className="h-title" label="Name" value={p.name} onSave={(name) => save({ name })} />
            <Editable
              multiline
              className="lead"
              label="About"
              placeholder="What is this project for?"
              value={p.about}
              onSave={(about) => save({ about })}
            />
          </fieldset>
          <aside className="rail">
            <fieldset disabled={!mayChange}>
              <dl>
                <Prop name="Status">{going ? <HealthMark health={going.health} /> : <span className="mut">No update yet</span>}</Prop>
                <Prop name="People">
                  <PeoplePicker value={p.team} disabled={!mayChange} onChange={(team) => save({ team })} />
                </Prop>
                <Prop name="Needed by">
                  <DuePicker none="No date" value={p.due} onChange={(due) => save({ due })} />
                </Prop>
                <Prop name="Colour">
                  <span className="dots">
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
                  </span>
                </Prop>
              </dl>
            </fieldset>
          </aside>
          <div className="tk-main">
            {tickets.length > 0 && <StageBar tickets={tickets} names />}
            {sprints.map((s) => (
              <SprintSection key={s.id} sprint={s} tickets={tickets.filter((t) => t.sprint === s.id)} mayChange={mayChange} />
            ))}
            {(loose.length > 0 || !sprints.length) && (
              <section>
                <h2>{sprints.length ? 'Not in a sprint' : 'Tickets'}</h2>
                <Lines tickets={loose} />
              </section>
            )}
            {mayChange && (
              <button type="button" className="ghost add-s" onClick={() => compose({ kind: 'sprint', project: p.id })}>
                <Symbol name="plus" size={15} />
                Add a sprint
              </button>
            )}
            <section>
              <h2>Boards</h2>
              <div className="walls small">
                {boards.map(({ board }) => (
                  <div className="wallcard" key={board.id}>
                    <button type="button" {...press(() => go(`notes/${board.id}`))}>
                      <BoardSketch board={board.id} />
                      <span className="cap">
                        <b>{board.name}</b>
                      </span>
                    </button>
                  </div>
                ))}
                {mayMakeBoard && (
                  <div className="wallcard">
                    <button
                      type="button"
                      onClick={() => go(`notes/${addBoard({ name: p.name, project: p.id, open: TEAM_BOARD.open }).id}`)}
                    >
                      <span className="sketch">
                        <Symbol name="plus" size={22} />
                      </span>
                      <span className="cap">
                        <b>New board</b>
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </section>
            <Activity on={p.id} />
          </div>
        </div>
      </div>
    </>
  );
}

/** What is being worked on first, what is finished last. */
const rank = (t: Ticket) => (t.stage === 'done' ? 2 : isActive(t) ? 0 : 1);
const Lines = ({ tickets }: { tickets: Ticket[] }) => (
  <div className="rows bare">
    {tickets
      .toSorted((a, b) => rank(a) - rank(b))
      .map((t) => (
        <Line key={t.id} ticket={t} />
      ))}
    {!tickets.length && <p className="empty">No tickets yet.</p>}
  </div>
);
function SprintSection({ sprint: s, tickets, mayChange }: { sprint: Sprint; tickets: Ticket[]; mayChange: boolean }) {
  return (
    <section className="p-sprint">
      <header>
        <button type="button" {...press(() => showSprint(s.id))}>
          <Symbol name="sprint" size={18} />
          <h2>{s.name}</h2>
          <Symbol name="next" size={14} />
        </button>
        <span className="mut">{sprintWord(s)}</span>
        <span className="grow" />
        {mayChange && (
          <IconButton icon="plus" size={16} label={`New ticket in ${s.name}`} onClick={() => compose({ kind: 'ticket', sprint: s.id })} />
        )}
      </header>
      {s.goal && <p className="mut">{s.goal}</p>}
      <Lines tickets={tickets} />
    </section>
  );
}
