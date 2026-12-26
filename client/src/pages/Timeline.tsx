// The same work over time: one row for each project or person, and a bar for each ticket, coloured by the stage it was in.
import { useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { pickedAt, STAGES, stageOf, type StageId, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { useBasil } from '../data/store.ts';
import { longDay, shortDate, span } from '../data/time.ts';
import { isActive } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { Avatar, cx, ProjectMark, Segments } from '../parts/basics.tsx';

const DAY = 864e5;
/** How many days the chart looks back, and how many it leaves for what is due. */
const RANGES = [
  { id: 'week', name: 'Week', back: 5, ahead: 2, every: 1 },
  { id: 'two', name: '2 weeks', back: 11, ahead: 3, every: 1 },
  { id: 'month', name: 'Month', back: 25, ahead: 5, every: 5 },
] as const;
type RangeId = (typeof RANGES)[number]['id'];
const useView = create<{ range: RangeId; by: 'project' | 'person' }>()(() => ({ range: 'two', by: 'project' }));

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

export function TimelineControls() {
  const { range, by } = useView();
  return (
    <>
      <Segments
        label="One row for each"
        value={by}
        options={[
          { id: 'project', name: 'Projects' },
          { id: 'person', name: 'People' },
        ]}
        onChange={(v) => useView.setState({ by: v })}
      />
      <Segments label="How far back" value={range} options={RANGES} onChange={(v) => useView.setState({ range: v })} />
    </>
  );
}
/** `hour` is when this was drawn, so the bars keep growing while Basil stays open. */
export function Timeline({ hour }: { hour: number }) {
  const view = useView();
  const range = RANGES.find((r) => r.id === view.range)!;
  const tickets = useBasil((s) => s.tickets);
  const projects = useBasil((s) => s.projects);
  const person = usePerson();
  const now = Math.max(hour, Date.now());
  const start = startOfDay(now - range.back * DAY);
  const shown = tickets
    .filter((t) => pickedAt(t))
    .map((ticket) => ({ ticket, parts: partsOf(ticket, now) }))
    .filter(({ ticket, parts }) => isActive(ticket) || (parts.at(-1)?.to ?? 0) > start)
    .sort((a, b) => Number(isActive(b.ticket)) - Number(isActive(a.ticket)) || b.parts[0]!.from - a.parts[0]!.from);
  const lanes: Lane[] =
    view.by === 'person'
      ? [...Map.groupBy(shown, (s) => person(s.ticket.who).id)].map(([id, own]) => ({
          id,
          mark: <Avatar who={id} size={26} />,
          name: person(id).first,
          shown: own,
        }))
      : [...projects, undefined].map((p) => ({
          id: p?.id ?? '',
          mark: <ProjectMark project={p} />,
          name: p?.name ?? 'No project',
          shown: shown.filter((s) => projects.find((x) => x.id === s.ticket.project) === p),
        }));
  return (
    <Chart
      lanes={lanes.filter((l) => l.shown.length)}
      start={start}
      end={start + (range.back + 1 + range.ahead) * DAY}
      every={range.every}
      now={now}
    />
  );
}

interface Lane {
  id: string;
  mark: ReactNode;
  name: string;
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
      {lanes.map(({ id, mark, name, shown }) => (
        <section key={id} className="lane">
          <header>
            {mark}
            <b>{name}</b>
          </header>
          <div className="track">
            <i className="now" style={{ left: at(now) }} />
            {shown.map(({ ticket, parts }) => (
              <WorkBar key={ticket.id} ticket={ticket} parts={parts} at={at} start={start} end={end} />
            ))}
          </div>
        </section>
      ))}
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
