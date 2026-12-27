// Who is working on what, and with whom. People down the side, projects or stages along the top.
// It shows where the work is, not how much anyone does.
import { useMemo, useState, type ReactNode } from 'react';
import { STAGES, stageOf, type Ticket, type Who } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { useBasil } from '../data/store.ts';
import { span } from '../data/time.ts';
import { isWaiting, stageSince, statusOf, useProject } from '../data/work.ts';
import { go, nearly, press } from '../nav.ts';
import { Avatar, Avatars, cx, ProjectMark, Ring } from '../parts/basics.tsx';
import { Divider } from '../parts/Divider.tsx';

export interface Column {
  id: string;
  title: ReactNode;
  has: (t: Ticket) => boolean;
  /** People who belong here, also without a ticket. */
  team?: Who[];
}
export const byStage: Column[] = STAGES.filter((s) => s.id !== 'done').map((s) => ({
  id: s.id,
  has: (t) => t.stage === s.id,
  title: (
    <span className="row">
      <Ring stage={s.id} />
      <b>{s.name}</b>
    </span>
  ),
}));
interface Props {
  tickets: Ticket[];
  people: Who[];
  columns: Column[];
}

/** Everyone in a ticket's conversation besides the person who has it, the latest to speak first. */
function useCompany(): (t: Ticket) => Who[] {
  const comments = useBasil((s) => s.comments);
  const feedback = useBasil((s) => s.feedback);
  const person = usePerson();
  const spoke = useMemo(() => {
    const all = [...comments, ...feedback].sort((a, b) => (a.at < b.at ? 1 : -1));
    const by = new Map<string, Set<Who>>();
    for (const { t, who } of all) by.set(t, (by.get(t) ?? new Set<Who>()).add(person(who).id));
    return by;
  }, [comments, feedback, person]);
  return (t) => [...(spoke.get(t.id) ?? [])].filter((who) => who !== person(t.who).id);
}

export function TeamMap({ tickets, people, columns }: Props) {
  const person = usePerson();
  const company = useCompany();
  // Pointing at someone leaves only the people they work with lit.
  const [near, setNear] = useState<Who>('');
  const open = tickets.filter((t) => t.stage !== 'done');
  const mine = Map.groupBy(open, (t) => (t.who ? person(t.who).id : ''));
  const ids = [...new Set([...people.map((who) => person(who).id), ...mine.keys()])].filter(Boolean);
  const partners = new Map(ids.map((id) => [id, partnersOf(id)]));

  function partnersOf(id: Who): Who[] {
    const own = mine.get(id) ?? [];
    const inTeams = columns.filter((c) => c.team?.includes(id)).flatMap((c) => c.team!);
    const inTalks = open.filter((t) => company(t).includes(id)).map((t) => person(t.who).id);
    const met = [...own.flatMap(company), ...inTalks, ...inTeams].filter((who) => who && who !== id && ids.includes(who));
    const times = Map.groupBy(met, (who) => who);
    return [...times.keys()].sort((a, b) => times.get(b)!.length - times.get(a)!.length);
  }
  const row = (id: Who) =>
    columns.map((c) => <Cell key={c.id} tickets={mine.get(id)?.filter(c.has)} on={c.team?.includes(id)} company={company} />);
  return (
    <div className="map-scroll">
      <div className="who-map" style={{ '--columns': columns.length } as object} onPointerLeave={() => setNear('')}>
        <div className="map-row map-top">
          <span />
          {columns.map((c, i) => (
            <div key={c.id}>
              {c.title}
              <Divider of="map" nth={i + 1} label="the columns" />
            </div>
          ))}
        </div>
        {ids.map((id) => (
          <div key={id} className={cx('map-row', near && near !== id && !partners.get(near)!.includes(id) && 'far')}>
            <div className="map-who" onPointerEnter={() => setNear(id)} onPointerLeave={() => setNear('')}>
              <Avatar who={id} size={38} />
              <span>
                <b className="one">{person(id).first}</b>
                <With who={partners.get(id)!} busy={mine.has(id)} />
              </span>
            </div>
            {row(id)}
          </div>
        ))}
        {mine.has('') && (
          <div className={cx('map-row', near && 'far')}>
            <div className="map-who">
              <Avatar who="" size={38} />
              <span>
                <b className="one">Nobody yet</b>
                <span className="mut">Ready to pick up</span>
              </span>
            </div>
            {row('')}
          </div>
        )}
      </div>
    </div>
  );
}
const With = ({ who, busy }: { who: Who[]; busy: boolean }) =>
  who.length ? (
    <span className="mut map-with">
      with <Avatars who={who} size={18} most={4} />
    </span>
  ) : (
    <span className="mut">{busy ? 'On their own' : 'Free right now'}</span>
  );

function Cell({ tickets = [], on, company }: { tickets?: Ticket[]; on?: boolean; company: (t: Ticket) => Who[] }) {
  return (
    <div className="map-cell">
      {tickets.map((t) => (
        <Tile key={t.id} ticket={t} company={company(t)} />
      ))}
      {!tickets.length && on && <span className="mut">On the team</span>}
    </div>
  );
}
function Tile({ ticket: t, company }: { ticket: Ticket; company: Who[] }) {
  const project = useProject(t.project);
  return (
    <button type="button" className={cx('map-tile', project && `c${project.c}`)} {...nearly(t.id)} {...press(() => go(t.id))}>
      <b className="one">{t.title}</b>
      <span className="row">
        <Ring stage={statusOf(t)} size={13} />
        <span className="mut one grow">{isWaiting(t) ? 'Not picked up' : `${stageOf(t.stage).name}, ${span(stageSince(t))}`}</span>
        <Avatars who={company} size={18} most={3} />
      </span>
      {project && (
        <span className="mut map-project">
          <ProjectMark project={project} />
          {project.name}
        </span>
      )}
    </button>
  );
}
