// The Projects app: every project with how far along it is, who on the team has what, and what was decided.
import type { Project, Ticket } from '../../../shared/model.ts';
import { isDesigner, usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { dayMonth, span } from '../data/time.ts';
import { coverOf, isActive, roundsOf, stageSince, useGoing, useProject } from '../data/work.ts';
import { compose, go, press, useRoute } from '../nav.ts';
import { Avatar, Avatars, Bar, cx, HealthMark, Picture, Progress, ProjectMark, Ring, Segments } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { DecisionLog } from './Decisions.tsx';
import { ProjectPage } from './Project.tsx';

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
  if (project) return <ProjectPage key={project.id} project={project} />;
  const view = (maySeeTeam && VIEWS.find((v) => v.id === rest)?.id) || 'projects';
  return (
    <>
      <Bar title="Projects">
        {maySeeTeam && <Segments label="Show" value={view} options={VIEWS} onChange={(v) => go(v === 'projects' ? v : `projects/${v}`)} />}
        {mayMake && (
          <button type="button" className="chip ico" onClick={() => compose({ kind: 'project' })}>
            <Symbol name="plus" size={16} />
            New project
          </button>
        )}
      </Bar>
      <div className="body">{view === 'team' ? <Team /> : view === 'decisions' ? <DecisionLog /> : <AllProjects />}</div>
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

/** What everyone is working on, and for how long. It shows where the work is, not how much anyone does. */
function Team() {
  const people = useBasil((s) => s.people);
  const person = usePerson();
  const active = Map.groupBy(useBasil((s) => s.tickets).filter(isActive), (t) => person(t.who).id);
  const ids = [...new Set([...people.filter(isDesigner).map((p) => p.id), ...active.keys()])];
  return (
    <div className="page team">
      {ids.map((id) => (
        <section key={id}>
          <header>
            <Avatar who={id} size={32} />
            <h2>{person(id).name}</h2>
          </header>
          <ul>
            {active.get(id)?.map((t) => (
              <li key={t.id}>
                <button type="button" className="line" {...press(() => go(t.id))}>
                  <Ring stage={t.stage} />
                  <span className="one grow">{t.title}</span>
                  <span className="mut nw">{span(stageSince(t))}</span>
                </button>
              </li>
            )) ?? <li className="mut none-yet">Free right now</li>}
          </ul>
        </section>
      ))}
    </div>
  );
}
