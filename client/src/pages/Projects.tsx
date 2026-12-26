// Projects: what the team is making, who is on it, and how it is going.
import { TEAM_BOARD, type Project } from '../../../shared/model.ts';
import { addBoard, useBoards } from '../data/board.ts';
import { patch, useBasil, useLevel } from '../data/store.ts';
import { shortDate } from '../data/time.ts';
import { addProject, coverOf, isActive, removeProject, roundsOf, useGoing } from '../data/work.ts';
import { compose, go, press, toast } from '../nav.ts';
import { Activity } from '../parts/Activity.tsx';
import { Avatars, Bar, cx, HealthMark, Picture, plural, ProjectMark, StageBar } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { DuePicker, PeoplePicker } from '../parts/pickers.tsx';
import { Editable } from '../parts/text.tsx';
import { BoardSketch } from './board/Sketch.tsx';
import { Prop } from './Ticket.tsx';
import { Line } from './Tickets.tsx';

const COLOURS = [1, 2, 3, 4, 5, 6, 7];

export function Projects({ id }: { id: string }) {
  const project = useBasil((s) => s.projects.find((p) => p.id === id));
  return project ? <ProjectPage key={project.id} project={project} /> : <ProjectList />;
}

function ProjectList() {
  const projects = useBasil((s) => s.projects);
  const mayMake = useLevel('tickets') === 2;
  const [open, done] = [projects.filter((p) => !p.done), projects.filter((p) => p.done)];
  const make = () => go(`projects/${addProject('New project').id}`);
  return (
    <>
      <Bar title="Projects">
        {mayMake && (
          <button type="button" className="btn pri" onClick={make}>
            New project
          </button>
        )}
      </Bar>
      <div className="body">
        <div className="page wide">
          <div className="projects">
            {open.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
          {!projects.length && <p className="empty">A project keeps tickets, people and boards for one piece of work together.</p>}
          {done.length > 0 && (
            <section>
              <h2>Finished</h2>
              <div className="projects">
                {done.map((p) => (
                  <ProjectCard key={p.id} project={p} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
function ProjectCard({ project: p }: { project: Project }) {
  const tickets = useBasil((s) => s.tickets).filter((t) => t.project === p.id);
  const going = useGoing()(p);
  const covers = tickets
    .flatMap((t) => {
      const cover = coverOf(roundsOf(t.id));
      return cover ? [{ cover, phone: t.phone }] : [];
    })
    .sort((a, b) => (a.cover.at < b.cover.at ? 1 : -1))
    .slice(0, 3);
  return (
    <button type="button" className="project" {...press(() => go(`projects/${p.id}`))}>
      <span className={cx('covers', `n${covers.length}`)}>
        {covers.map(({ cover, phone }) => (
          <Picture key={cover.id} round={cover} phone={phone} />
        ))}
        {!covers.length && <ProjectMark project={p} />}
      </span>
      <span className="row tight">
        <ProjectMark project={p} />
        <b className="one grow">{p.name}</b>
        {!p.done && going && <HealthMark health={going.health} />}
      </span>
      <span className="mut two-l">{p.about}</span>
      <StageBar tickets={tickets} />
      <span className="foot">
        <span className="mut grow">
          {plural(tickets.length, 'ticket')}
          {p.due && !p.done && `, needed by ${shortDate(p.due)}`}
        </span>
        <Avatars who={p.team} size={24} most={4} />
      </span>
    </button>
  );
}

function ProjectPage({ project: p }: { project: Project }) {
  const tickets = useBasil((s) => s.tickets).filter((t) => t.project === p.id);
  const boards = useBoards().filter((b) => b.board.project === p.id);
  const mayChange = useLevel('tickets') === 2;
  const mayMakeBoard = useLevel('board') === 2;
  const going = useGoing()(p);
  const save = (change: Partial<Project>) => patch('projects', p.id, change);
  const remove = () => {
    const undo = removeProject(p);
    go('projects');
    toast(`${p.name} deleted. Its tickets are still there.`, 'Undo', undo);
  };
  const [open, done] = [tickets.filter((t) => t.stage !== 'done'), tickets.filter((t) => t.stage === 'done')];
  return (
    <>
      <Bar
        onBack={() => go('projects')}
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
                  <DuePicker value={p.due} onChange={(due) => save({ due })} />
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
            <section>
              <h2>Tickets</h2>
              <StageBar tickets={tickets} names />
              <div className="rows bare">
                {open
                  .toSorted((a, b) => Number(isActive(b)) - Number(isActive(a)))
                  .map((t) => (
                    <Line key={t.id} ticket={t} />
                  ))}
                {done.map((t) => (
                  <Line key={t.id} ticket={t} />
                ))}
              </div>
              {!tickets.length && <p className="empty">No tickets yet.</p>}
            </section>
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
