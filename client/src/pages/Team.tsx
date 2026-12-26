// Who is working on what, how long they have been on it, and where each piece of work is.
import { useState } from 'react';
import { create } from 'zustand';
import { pickedAt, STAGES, stageOf, TEAMS, type StageId, type Ticket } from '../../../shared/model.ts';
import { isDesigner, usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { dayOf, longDay, shortDate, span } from '../data/time.ts';
import { isActive, isWaiting, stageSince } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { Avatar, Bar, cx, plural, Ring, Segments, TeamName } from '../parts/basics.tsx';
import { PickUpButton } from '../parts/PickedUp.tsx';

const DAY = 864e5;
/** How many days the chart looks back, and how many it leaves for what is due. */
const RANGES = [
  { id: 'week', name: 'Week', back: 5, ahead: 2, every: 1 },
  { id: 'two', name: '2 weeks', back: 11, ahead: 3, every: 1 },
  { id: 'month', name: 'Month', back: 25, ahead: 5, every: 5 },
] as const;
type RangeId = (typeof RANGES)[number]['id'];
const useView = create<{ range: RangeId; view: 'chart' | 'list' }>()(() => ({ range: 'two', view: 'chart' }));

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

interface Part {
  stage: StageId;
  from: number;
  to: number;
}
/** The stages a ticket went through, from when it was picked up until it was handed off, or now. */
function partsOf(t: Ticket, now: number): Part[] {
  const picked = Date.parse(pickedAt(t));
  if (!picked) return [];
  const log = (t.log ?? []).map((l) => ({ stage: l.s, at: Date.parse(l.at) }));
  const first = log.findLast((l) => l.at <= picked)?.stage ?? (log.length ? 'brief' : t.stage);
  const moves = [{ stage: first, at: picked }, ...log.filter((l) => l.at > picked)];
  return moves
    .map((m, i) => ({ stage: m.stage, from: m.at, to: moves[i + 1]?.at ?? now }))
    .filter((p) => p.stage !== 'done' && p.to > p.from);
}

/** `hour` is when this was drawn, so the bars keep growing while Basil stays open. */
export function Team({ hour }: { hour: number }) {
  const { range: rangeId, view } = useView();
  const range = RANGES.find((r) => r.id === rangeId)!;
  const tickets = useBasil((s) => s.tickets);
  const people = useBasil((s) => s.people);
  const person = usePerson();
  const now = Math.max(hour, Date.now());
  const start = startOfDay(now - range.back * DAY);

  const byPerson = Map.groupBy(tickets.filter(pickedAt), (t) => person(t.who).id);
  const designers = people.filter((p) => isDesigner(p) || byPerson.has(p.id));
  const ids = [...new Set([...designers.map((p) => p.id), ...[...byPerson].filter(([, l]) => l.some(isActive)).map(([id]) => id)])];
  const lanes = ids
    .map((id) => ({
      id,
      shown: (byPerson.get(id) ?? [])
        .map((ticket) => ({ ticket, parts: partsOf(ticket, now) }))
        .filter(({ ticket, parts }) => isActive(ticket) || (parts.at(-1)?.to ?? 0) > start)
        .sort((a, b) => Number(isActive(b.ticket)) - Number(isActive(a.ticket)) || b.parts[0]!.from - a.parts[0]!.from),
    }))
    .sort((a, b) => b.shown.length - a.shown.length);
  const active = tickets.filter(isActive);
  const waiting = tickets.filter(isWaiting);
  const busy = new Set(active.map((t) => person(t.who).id));
  const free = designers.filter((p) => !busy.has(p.id)).map((p) => person(p.id).first);

  return (
    <>
      <Bar title="Team">
        {view === 'chart' && (
          <Segments label="How far back" value={rangeId} options={RANGES} onChange={(v) => useView.setState({ range: v })} />
        )}
        <Segments
          label="View"
          value={view}
          options={[
            { id: 'chart', name: 'Chart', icon: 'lanes' },
            { id: 'list', name: 'Table', icon: 'list' },
          ]}
          onChange={(v) => useView.setState({ view: v })}
        />
      </Bar>
      <div className="body">
        <div className="page wide">
          <p className="hello">
            {active.length ? `${plural(active.length, 'ticket')} in the works.` : 'Nothing is in the works.'}{' '}
            <span>
              {waiting.length ? `${waiting.length} not picked up yet. ` : ''}
              {free.length > 0 && `${free.join(' and ')} ${free.length === 1 ? 'is' : 'are'} free.`}
            </span>
          </p>
          {view === 'chart' ? (
            <Chart lanes={lanes} start={start} end={start + (range.back + 1 + range.ahead) * DAY} every={range.every} now={now} />
          ) : (
            <Table tickets={active} />
          )}
          <div className="two">
            <Waiting tickets={waiting} />
            <Sources tickets={tickets.filter((t) => t.stage !== 'done')} />
          </div>
        </div>
      </div>
    </>
  );
}

interface Lane {
  id: string;
  shown: { ticket: Ticket; parts: Part[] }[];
}
interface ChartProps {
  lanes: Lane[];
  start: number;
  end: number;
  every: number;
  now: number;
}
function Chart({ lanes, start, end, every, now }: ChartProps) {
  const person = usePerson();
  const at = (time: number) => `${Math.min(100, Math.max(0, ((time - start) / (end - start)) * 100))}%`;
  const today = startOfDay(now);
  const days = Array.from({ length: Math.round((end - start) / DAY) }, (_, i) => startOfDay(start + i * DAY + DAY / 2));
  return (
    <figure className="lanes" aria-label="What everyone is working on, day by day">
      <div className="axis" aria-hidden="true">
        {days.map(
          (d, i) =>
            (d === today || (i % every === 0 && Math.abs(d - today) >= every * DAY)) && (
              <span key={d} className={cx(d === today && 'on')} style={{ left: at(d), width: `${100 / days.length}%` }}>
                {d === today
                  ? 'Today'
                  : new Date(d).toLocaleDateString(
                      'en-GB',
                      every > 1 ? { day: 'numeric', month: 'short' } : { weekday: 'narrow', day: 'numeric' },
                    )}
              </span>
            ),
        )}
      </div>
      {lanes.map(({ id, shown }) => {
        const n = shown.filter((s) => isActive(s.ticket)).length;
        return (
          <section key={id} className="lane">
            <header>
              <Avatar who={id} size={34} />
              <span>
                <b>{person(id).first}</b>
                <span className="mut">{n ? `${n} on the go` : 'Free'}</span>
              </span>
            </header>
            <div className="track">
              <i className="now" style={{ left: at(now) }} />
              {shown.map(({ ticket, parts }) => (
                <WorkBar key={ticket.id} ticket={ticket} parts={parts} at={at} start={start} end={end} />
              ))}
            </div>
          </section>
        );
      })}
      <figcaption>
        {STAGES.filter((s) => s.id !== 'done').map((s, i) => (
          <span key={s.id}>
            <i className={`st${i}`} />
            {s.name}
          </span>
        ))}
        <span>
          <i className="flag" />
          Needed by
        </span>
      </figcaption>
    </figure>
  );
}

function WorkBar({
  ticket: t,
  parts,
  at,
  start,
  end,
}: {
  ticket: Ticket;
  parts: Part[];
  at: (time: number) => string;
  start: number;
  end: number;
}) {
  const [hovered, setHovered] = useState(false);
  const from = parts[0]?.from ?? start;
  const to = parts.at(-1)?.to ?? from;
  const due = t.due ? Date.parse(`${t.due}T18:00`) : 0;
  const iso = (time: number) => new Date(time).toISOString();
  const done = t.stage === 'done';
  const took = span(iso(from), iso(to));
  // A short bar near the right edge has more room for its name on the left.
  const share = (time: number) => (time - start) / (end - start);
  const late = share(from) > 0.3 && share(to) - share(from) < 0.3;
  return (
    <button
      type="button"
      className={cx('work', done && 'over')}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      {...press(() => go(t.id))}
    >
      <span className="name" style={late ? { right: `calc(100% - ${at(to)})` } : { left: at(from) }}>
        <b className="one">{t.title}</b>
        <span className="mut nw">{done ? `Handed off after ${took}` : `${stageOf(t.stage).name}, ${took}`}</span>
      </span>
      <span className="stages">
        {parts
          .filter((p) => p.to > start)
          .map((p) => (
            <i
              key={p.from}
              className={`st${STAGES.findIndex((s) => s.id === p.stage)}`}
              style={{ left: at(p.from), width: `calc(${at(p.to)} - ${at(p.from)})` }}
            />
          ))}
        {due > start && due < end && !done && <i className={cx('flag', due < to && 'late')} style={{ left: at(due) }} />}
      </span>
      {hovered && (
        <span className="hint" style={late ? { right: `calc(100% - ${at(to)})` } : { left: at(Math.max(start, from)) }}>
          <span>
            Picked up {longDay(iso(from))}
            {t.due && `, needed by ${shortDate(t.due)}`}
          </span>
          {parts.map((p) => (
            <span key={p.from}>
              <i className={`st${STAGES.findIndex((s) => s.id === p.stage)}`} />
              {stageOf(p.stage).name}
              <b>{span(iso(p.from), iso(p.to))}</b>
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

function Table({ tickets }: { tickets: Ticket[] }) {
  const person = usePerson();
  const sorted = tickets.toSorted((a, b) => person(a.who).name.localeCompare(person(b.who).name) || (pickedAt(a) < pickedAt(b) ? -1 : 1));
  return (
    <div className="grid-w">
      <table className="grid">
        <thead>
          <tr>
            {['Designer', 'Ticket', 'Where it is', 'There for', 'Worked on for', 'Asked by', 'Needed by'].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((t) => (
            <tr key={t.id}>
              <td>
                <span className="row tight">
                  <Avatar who={t.who} size={22} />
                  {person(t.who).first}
                </span>
              </td>
              <td>
                <button type="button" className="to" {...press(() => go(t.id))}>
                  {t.title}
                </button>
              </td>
              <td>
                <span className="row tight">
                  <Ring stage={t.stage} />
                  {stageOf(t.stage).name}
                </span>
              </td>
              <td>{span(stageSince(t))}</td>
              <td>{span(pickedAt(t))}</td>
              <td>
                <TeamName id={t.from} />
              </td>
              <td className={cx(!!t.due && t.due < dayOf() && 'red')}>{t.due ? shortDate(t.due) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
              <button type="button" className="tx one" {...press(() => go(t.id))}>
                {t.title}
              </button>
              <span className="mut nw">{span(t.at)}</span>
              <span className="grow" />
              {mayPickUp && <PickUpButton ticket={t} small />}
            </li>
          ))}
      </ul>
      {!tickets.length && <p className="empty">Everything has someone on it.</p>}
    </section>
  );
}

/** Which teams the open work is for. */
function Sources({ tickets }: { tickets: Ticket[] }) {
  const counts = TEAMS.map((team) => ({ team, n: tickets.filter((t) => (t.from ?? 'design') === team.id).length }))
    .filter((c) => c.n)
    .sort((a, b) => b.n - a.n);
  const most = counts[0]?.n ?? 1;
  return (
    <section>
      <h2>Who it’s for</h2>
      <ul className="src">
        {counts.map(({ team, n }) => (
          <li key={team.id}>
            <span>{team.name}</span>
            <span className="len">
              <i style={{ width: `${(n / most) * 100}%` }} />
            </span>
            <b>{n}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
