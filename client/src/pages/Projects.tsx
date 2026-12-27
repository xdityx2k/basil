// The Projects app: every project with how far along it is, who on the team has what, and what was decided.
import { Activity, useState } from 'react';
import type { Project, Ticket } from '../../../shared/model.ts';
import { isDesigner } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { dayMonth } from '../data/time.ts';
import { coverOf, roundsOf, useGoing, useProject } from '../data/work.ts';
import { compose, go, press, useRoute } from '../nav.ts';
import { Avatars, Bar, cx, HealthMark, Picture, Progress, ProjectMark, Segments } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { DecisionLog } from './Decisions.tsx';
import { ProjectPage } from './Project.tsx';
import { byStage, TeamMap, type Column } from './TeamMap.tsx';

type View = 'projects' | 'team' | 'decisions';
const VIEWS: { id: View; name: string }[] = [
  { id: 'projects', name: 'Projects' },
  { id: 'team', name: 'Team' },
  { id: 'decisions', name: 'Decisions' },
];

export default function ProjectsApp() {
  const { rest } = useRoute();
  const project = useProject(rest);
  const maySeeTeam = useLevel('team') > 0;
  const mayMake = useLevel('tickets') === 2;
  const view = (maySeeTeam && VIEWS.find((v) => v.id === rest)?.id) || 'projects';
  return (
    <>
      {project && <ProjectPage key={project.id} project={project} />}
      <Activity mode={project ? 'hidden' : 'visible'}>
        <Bar title="Projects">
          {maySeeTeam && (
            <Segments label="Show" value={view} options={VIEWS} onChange={(v) => go(v === 'projects' ? v : `projects/${v}`)} />
          )}
          {mayMake && (
            <button type="button" className="chip ico" onClick={() => compose({ kind: 'project' })}>
              <Symbol name="plus" size={16} />
              New project
            </button>
          )}
        </Bar>
        <div className="body">{view === 'team' ? <Team /> : view === 'decisions' ? <DecisionLog /> : <AllProjects />}</div>
      </Activity>
    </>
  );
}

function AllProjects() {
  const tickets = useBasil((s) => s.tickets);
  const projects = useBasil((s) => s.projects).toSorted((a, b) => Number(!!a.done) - Number(!!b.done));
  return (
    <ul className="page wide projects">
      {projects.map((p) => (
        <ProjectTile key={p.id} project={p} tickets={tickets.filter((t) => t.project === p.id)} />
      ))}
      {!projects.length && <li className="empty">A project keeps the tickets and sprints for one goal together.</li>}
    </ul>
  );
}
function ProjectTile({ project: p, tickets }: { project: Project; tickets: Ticket[] }) {
  useBasil((s) => s.rounds);
  const going = useGoing()(p);
  const designs = tickets.map((ticket) => ({ ticket, cover: coverOf(roundsOf(ticket.id)) })).filter((d) => d.cover);
  return (
    <li className={cx(p.done && 'over-with')}>
      <button type="button" {...press(() => go(`projects/${p.id}`))}>
        <span className={cx('mosaic', designs.length > 2 && 'many')}>
          {designs.slice(0, 3).map(({ ticket, cover }) => (
            <Picture key={ticket.id} round={cover} phone={ticket.phone && !cover!.wide} />
          ))}
          {!designs.length && <span className="mut">No designs yet</span>}
        </span>
        <span className="row">
          <ProjectMark project={p} />
          <b className="grow one">{p.name}</b>
          {going && <HealthMark health={going.health} />}
        </span>
        <span className="row mut">
          <Progress tickets={tickets} />
          <span className="grow">{p.done ? 'Finished' : p.due && `By ${dayMonth(p.due)}`}</span>
          <Avatars who={p.team} size={24} />
        </span>
      </button>
    </li>
  );
}

type Side = 'project' | 'stage';
const SIDES: { id: Side; name: string }[] = [
  { id: 'project', name: 'By project' },
  { id: 'stage', name: 'By status' },
];
/** Everyone's work on one map. */
function Team() {
  const [side, setSide] = useState<Side>('project');
  const people = useBasil((s) => s.people);
  const tickets = useBasil((s) => s.tickets);
  const projects = useBasil((s) => s.projects).filter((p) => !p.done);
  const going = useGoing();
  const byProject = projects.map((p): Column => {
    const health = going(p)?.health;
    return {
      id: p.id,
      has: (t) => t.project === p.id,
      team: p.team,
      title: (
        <button type="button" {...press(() => go(`projects/${p.id}`))}>
          <span className="row">
            <ProjectMark project={p} />
            <b className="one">{p.name}</b>
          </span>
          <span className="row mut">
            {health && <HealthMark health={health} />}
            {p.due && `By ${dayMonth(p.due)}`}
          </span>
        </button>
      ),
    };
  });
  const isLoose = (t: Ticket) => !projects.some((p) => p.id === t.project);
  if (tickets.some((t) => t.stage !== 'done' && isLoose(t))) byProject.push({ id: '', has: isLoose, title: <b>No project</b> });
  return (
    <div className="page wide team">
      <Segments label="Along the top" value={side} options={SIDES} onChange={setSide} />
      <TeamMap tickets={tickets} people={people.filter(isDesigner).map((p) => p.id)} columns={side === 'project' ? byProject : byStage} />
    </div>
  );
}
