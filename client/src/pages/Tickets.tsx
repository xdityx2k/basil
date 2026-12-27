// The Tickets app: every ticket as a board, a list or a calendar, and the one you opened.
import { Activity, memo, useEffect, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { STAGES, stageOf, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { warm } from '../data/pictures.ts';
import { useBasil } from '../data/store.ts';
import { coverOf, isWaiting, useProject, useRounds, useTicket } from '../data/work.ts';
import { go, goBack, nearly, press, useRoute } from '../nav.ts';
import { useWhere } from '../where.ts';
import { Avatar, Bar, Picture, ProjectMark, Ring, Segments, Tag } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Menu, MenuItem } from '../parts/overlay.tsx';
import { Cycles } from '../parts/Cycles.tsx';
import { Due } from '../parts/Due.tsx';
import { Review } from './Review.tsx';
import { TicketPage } from './Ticket.tsx';
import { TicketBoard } from './TicketBoard.tsx';
import { TicketCalendar } from './TicketCalendar.tsx';

export default function TicketsApp() {
  const { page, round } = useRoute();
  const isTicket = !!useTicket(page);
  const next = useWhere((s) => s.next);
  const cover = coverOf(useRounds(next));
  useEffect(() => warm(cover), [cover]);
  return (
    <>
      {/* What you came from stays built while a ticket is open, so going back only has to show it. */}
      <Activity mode={isTicket ? 'hidden' : 'visible'}>
        <Tickets />
      </Activity>
      {[...new Set([page, next])].map((id) => (
        <Activity key={id} mode={id === page ? 'visible' : 'hidden'}>
          <OneTicket id={id} round={id === page ? round : null} />
        </Activity>
      ))}
    </>
  );
}
const OneTicket = memo(function OneTicket({ id, round }: { id: string; round: number | null }) {
  const ticket = useTicket(id);
  const rounds = useRounds(id);
  if (!ticket) return null;
  if (round && rounds.length) return <Review ticket={ticket} at={round - 1} />;
  return <TicketPage ticket={ticket} onBack={goBack} />;
});

interface Only {
  tag: string;
  who: string;
  project: string;
  /** Only the ones nobody has picked up. */
  waiting: boolean;
}
const EVERYTHING: Only = { tag: '', who: '', project: '', waiting: false };
const VIEWS = [
  { id: 'board', name: 'Board', icon: 'board' },
  { id: 'list', name: 'List', icon: 'list' },
  { id: 'calendar', name: 'Calendar', icon: 'calendar' },
] as const;
/** Kept while Basil is open, so coming back shows the same view. */
const useView = create<Only & { view: (typeof VIEWS)[number]['id'] }>()(() => ({ view: 'board', ...EVERYTHING }));

function Tickets() {
  const { view, tag, who, project, waiting } = useView();
  const person = usePerson();
  const shown = useBasil((s) => s.tickets)
    .filter(
      (t) =>
        (!tag || t.tags?.includes(tag)) &&
        (!who || person(t.who).id === who) &&
        (!project || t.project === project) &&
        (!waiting || isWaiting(t)),
    )
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const stages = STAGES.map((s) => ({ ...s, tickets: shown.filter((t) => t.stage === s.id) }));
  return (
    <>
      <Bar title="Tickets">
        <Filter />
        <Segments label="View" value={view} options={VIEWS} onChange={(v) => useView.setState({ view: v })} />
      </Bar>
      <div className="body">
        {view === 'board' ? (
          <TicketBoard stages={stages} project={project} />
        ) : view === 'calendar' ? (
          <TicketCalendar tickets={shown} project={project} />
        ) : (
          <div className="rows">
            {stages.map((s) => (
              <Rows key={s.id} mark={<Ring stage={s.id} />} name={s.name} tickets={s.tickets} />
            ))}
            {!shown.length && <p className="empty pad">No tickets here.</p>}
          </div>
        )}
      </div>
    </>
  );
}

function Rows({ mark, name, tickets }: { mark: ReactNode; name: string; tickets: Ticket[] }) {
  const [open, setOpen] = useState(true);
  if (!tickets.length) return null;
  return (
    <section>
      <button type="button" className="rows-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {mark}
        <b>{name}</b>
        <span className="mut">{tickets.length}</span>
        <Symbol name="next" size={13} />
      </button>
      {open && tickets.map((t) => <Line key={t.id} ticket={t} />)}
    </section>
  );
}
/** `inProject`: the project is already clear from where the line is. */
export const Line = memo(function Line({ ticket: t, inProject }: { ticket: Ticket; inProject?: boolean }) {
  const cover = coverOf(useRounds(t.id));
  const project = useProject(inProject ? '' : t.project);
  return (
    <button type="button" className="line two-lines" {...nearly(t.id)} {...press(() => go(t.id))}>
      {cover ? (
        <Picture round={cover} phone={t.phone} className="mini" />
      ) : (
        <span className="mini no-pic">
          <Ring stage={t.stage} size={18} />
        </span>
      )}
      <span className="grow">
        <b className="one">{t.title}</b>
        <span className="sub mut">
          {cover ? <Cycles ticket={t.id} /> : <span>{isWaiting(t) ? 'Not picked up' : stageOf(t.stage).name}</span>}
          {project && <span className="one">{project.name}</span>}
        </span>
      </span>
      <Due ticket={t} />
      <Avatar who={isWaiting(t) ? '' : t.who} size={26} />
    </button>
  );
});

/** One button for every way to narrow the list. What is on shows as chips you can remove. */
function Filter() {
  const { tag, who, project, waiting } = useView();
  const projects = useBasil((s) => s.projects);
  const tags = useBasil((s) => s.tags);
  const people = useBasil((s) => s.people);
  const me = useBasil((s) => s.me);
  const person = usePerson();
  const chosen = projects.find((p) => p.id === project);
  const active = tags.find((t) => t.id === tag);
  const mine = who === person(me).id;
  return (
    <>
      {waiting && <Chosen without={{ waiting: false }}>Not picked up</Chosen>}
      {chosen && (
        <Chosen without={{ project: '' }}>
          <ProjectMark project={chosen} />
          {chosen.name}
        </Chosen>
      )}
      {who && !mine && (
        <Chosen without={{ who: '' }}>
          <Avatar who={who} size={20} />
          {person(who).first}
        </Chosen>
      )}
      {active && (
        <Chosen without={{ tag: '' }}>
          <Tag tag={active} />
        </Chosen>
      )}
      <Segments
        label="Whose"
        value={mine ? 'mine' : 'all'}
        options={[
          { id: 'all', name: 'All' },
          { id: 'mine', name: 'Mine' },
        ]}
        onChange={(v) => useView.setState({ who: v === 'mine' ? person(me).id : '' })}
      />
      <Menu className="ib" label="Filter" end button={<Symbol name="filter" />}>
        {(close) => {
          const pick = (change: Partial<Only>) => () => {
            useView.setState(change);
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
const Chosen = ({ without, children }: { without: Partial<Only>; children: ReactNode }) => (
  <button type="button" className="chip" title="Stop filtering by this" onClick={() => useView.setState(without)}>
    {children}
    <Symbol name="x" size={13} />
  </button>
);
