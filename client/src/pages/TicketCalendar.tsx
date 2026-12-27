// Tickets on the day they are needed, with the sprints and the ends of projects around them.
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { memo, useMemo, useState } from 'react';
import { stageOf, type Project, type Sprint, type Ticket } from '../../../shared/model.ts';
import { patch, useBasil, useLevel } from '../data/store.ts';
import {
  addDays,
  dayAway,
  dayOf,
  daysBetween,
  firstOf,
  monthName,
  shortDate,
  stepMonth,
  WEEKDAYS,
  weekday,
  weeksOf,
} from '../data/time.ts';
import { inOrder, isWaiting, useProject } from '../data/work.ts';
import { compose, go, nearly, press, toast } from '../nav.ts';
import { Avatar, cx, IconButton, ProjectMark } from '../parts/basics.tsx';
import { Month } from '../parts/Calendar.tsx';
import { Divider } from '../parts/Divider.tsx';
import { Symbol } from '../parts/icons.tsx';
import { letGoOn } from '../parts/letGo.ts';
import { Menu } from '../parts/overlay.tsx';
import { useWide } from '../parts/wide.ts';
import { Line } from './Tickets.tsx';

interface Props {
  tickets: Ticket[];
  /** Only this project is on show. */
  project: string;
}
/** What happens on each day. */
interface Plan extends Props {
  sprints: Sprint[];
  due: Map<string, Ticket[]>;
  ends: Map<string, Project[]>;
}
const done = (t: Ticket) => t.stage === 'done';

export function TicketCalendar({ tickets, project }: Props) {
  const projects = useBasil((s) => s.projects);
  const sprints = useBasil((s) => s.sprints);
  const plan = useMemo<Plan>(() => {
    const dated = tickets.filter((t) => t.due).sort((a, b) => Number(done(a)) - Number(done(b)));
    const ending = projects.filter((p) => p.due && !p.done && (!project || p.id === project));
    return {
      tickets,
      project,
      sprints: inOrder(sprints.filter((s) => !project || s.project === project)),
      due: Map.groupBy(dated, (t) => t.due!),
      ends: Map.groupBy(ending, (p) => p.due!),
    };
  }, [tickets, project, projects, sprints]);
  return useWide() ? <WholeMonth {...plan} /> : <Agenda {...plan} />;
}

/* With room for it: a month to look at and rearrange */

const NO_DAY = 'none';

function WholeMonth(plan: Plan) {
  const [month, setMonth] = useState(firstOf(dayOf()));
  const [way, setWay] = useState(1);
  const [held, setHeld] = useState<Ticket>();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const show = (next: string) => {
    setWay(next > month ? 1 : -1);
    setMonth(next);
  };
  const onDragEnd = (e: DragEndEvent) => {
    const t = held;
    setHeld(undefined);
    const day = letGoOn(e);
    if (!t || !day) return;
    const due = day === NO_DAY ? '' : day;
    if (due === (t.due ?? '')) return;
    patch('tickets', t.id, { due });
    toast(due ? `${t.title} is needed by ${shortDate(due)}` : `${t.title} has no date now`, 'Undo', () =>
      patch('tickets', t.id, { due: t.due ?? '' }),
    );
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setHeld(plan.tickets.find((t) => t.id === active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setHeld(undefined)}
    >
      <div className="cal">
        <section>
          <header>
            <h2 className="grow">{monthName(month)}</h2>
            <button type="button" className="btn sml" onClick={() => show(firstOf(dayOf()))}>
              Today
            </button>
            <IconButton icon="back" size={17} label="Month before" onClick={() => show(stepMonth(month, -1))} />
            <IconButton icon="next" size={17} label="Next month" onClick={() => show(stepMonth(month, 1))} />
          </header>
          <div className="cal-names" aria-hidden="true">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="cal-weeks" key={month} style={{ '--way': way } as object}>
            {weeksOf(month).map((days) => (
              <Week key={days[0]} days={days} month={month} {...plan} />
            ))}
          </div>
        </section>
        <Undated tickets={plan.tickets.filter((t) => !t.due && !done(t))} />
      </div>
      <DragOverlay dropAnimation={{ duration: 200, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' }}>
        {held && <ChipFace ticket={held} lifted />}
      </DragOverlay>
    </DndContext>
  );
}

/** Sprints that overlap get a line each, and keep it from the first week to the last. */
function linesOf(sprints: Sprint[]) {
  const ends: string[] = [];
  return new Map(
    sprints.map((s) => {
      const free = ends.findIndex((end) => end < s.from);
      const line = free < 0 ? ends.length : free;
      ends[line] = s.to;
      return [s.id, line];
    }),
  );
}
function Week({ days, month, sprints, due, ends, project }: Plan & { days: string[]; month: string }) {
  const [first, last] = [days[0]!, days[6]!];
  const lines = useMemo(() => linesOf(sprints), [sprints]);
  const here = sprints.filter((s) => s.from <= last && s.to >= first);
  const count = Math.max(0, ...here.map((s) => lines.get(s.id)! + 1));
  return (
    <div className="cal-week" style={{ '--lines': count } as object}>
      {days.map((d) => (
        <Day key={d} day={d} other={firstOf(d) !== month} tickets={due.get(d)} ends={ends.get(d)} project={project} />
      ))}
      {here.map((s) => (
        <Bar key={s.id} sprint={s} first={first} last={last} line={lines.get(s.id)!} />
      ))}
    </div>
  );
}
function Bar({ sprint: s, first, last, line }: { sprint: Sprint; first: string; last: string; line: number }) {
  const project = useProject(s.project);
  const from = Math.max(0, daysBetween(first, s.from));
  const to = Math.min(6, daysBetween(first, s.to));
  return (
    <span
      className={cx('cal-bar', project && `c${project.c}`, s.from >= first && 'opens', s.to <= last && 'closes')}
      style={{ '--from': from, '--days': to - from + 1, '--line': line } as object}
      title={[s.name, project?.name, s.goal].filter(Boolean).join(' · ')}
    >
      {s.name}
    </span>
  );
}

/** How many tickets a day shows before the rest wait behind one line. */
const MOST = 3;

interface DayProps {
  day: string;
  /** Belongs to the month before or after. */
  other: boolean;
  tickets?: Ticket[];
  ends?: Project[];
  project: string;
}
const Day = memo(function Day({ day, other, tickets = [], ends = [], project }: DayProps) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  const mayAdd = useLevel('tickets') > 0;
  const today = dayOf();
  const shown = tickets.length > MOST ? tickets.slice(0, MOST - 1) : tickets;
  return (
    <div
      ref={setNodeRef}
      className={cx('cal-day', day === today && 'now', other && 'other', weekday(day) > 4 && 'rest', isOver && 'over')}
      role="group"
      aria-label={shortDate(day)}
      data-drop={day}
    >
      <span className="cal-n">
        {mayAdd && (
          <IconButton
            icon="plus"
            size={14}
            label={`New ticket for ${shortDate(day)}`}
            onClick={() => compose({ kind: 'ticket', due: day, project })}
          />
        )}
        <b>{Number(day.slice(8))}</b>
      </span>
      {ends.map((p) => (
        <button type="button" key={p.id} className={`cal-end c${p.c}`} {...press(() => go(`projects/${p.id}`))}>
          <Symbol name="target" size={13} />
          <span className="one">{p.name} ends</span>
        </button>
      ))}
      {shown.map((t) => (
        <Chip key={t.id} ticket={t} />
      ))}
      {tickets.length > shown.length && (
        <Menu className="cal-more" button={`${tickets.length - shown.length} more`}>
          {() => (
            <div className="cal-rest">
              <h3>{shortDate(day)}</h3>
              {tickets.slice(shown.length).map((t) => (
                <Chip key={t.id} ticket={t} />
              ))}
            </div>
          )}
        </Menu>
      )}
    </div>
  );
});

const Chip = memo(function Chip({ ticket: t }: { ticket: Ticket }) {
  const isDesigner = useLevel('tickets') === 2;
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: t.id, disabled: !isDesigner });
  return (
    <div
      ref={setNodeRef}
      className={cx('cal-slot', isDragging && 'gone')}
      role="link"
      tabIndex={0}
      {...nearly(t.id)}
      {...listeners}
      onKeyDown={(e) => e.key === 'Enter' && go(t.id)}
      onClick={() => go(t.id)}
    >
      <ChipFace ticket={t} />
    </div>
  );
});
function ChipFace({ ticket: t, lifted }: { ticket: Ticket; lifted?: boolean }) {
  const project = useProject(t.project);
  const late = !done(t) && !!t.due && t.due < dayOf();
  return (
    <span
      className={cx('cal-chip', project && `c${project.c}`, done(t) && 'done', late && 'late', lifted && 'lifted')}
      title={`${t.title}, ${stageOf(t.stage).name}`}
    >
      <span className="one grow">{t.title}</span>
      <Avatar who={isWaiting(t) ? '' : t.who} size={17} />
    </span>
  );
}

/** What nobody has given a day yet, ready to be dropped on one. */
function Undated({ tickets }: { tickets: Ticket[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: NO_DAY });
  return (
    <aside ref={setNodeRef} className={cx('cal-tray', isOver && 'over')} data-drop={NO_DAY}>
      <Divider of="tray" at="start" label="this list" />
      <h3>
        No date <span className="mut">{tickets.length || ''}</span>
      </h3>
      {tickets.map((t) => (
        <Chip key={t.id} ticket={t} />
      ))}
      <p className="mut">{tickets.length ? 'Drag one onto the day it’s needed.' : 'Everything has a date.'}</p>
    </aside>
  );
}

/* On a phone: a small month, and under it what comes next */

function Agenda({ due, ends, sprints, tickets }: Plan) {
  const today = dayOf();
  const [day, setDay] = useState(today);
  const now = sprints.filter((s) => s.from <= day && s.to >= day);
  const undated = tickets.filter((t) => !t.due && !done(t));
  const days = [...new Set([...due.keys(), ...ends.keys()])].filter((d) => d >= day && d < addDays(day, 60)).sort();
  if (days[0] !== day) days.unshift(day);
  return (
    <div className="agenda">
      <Month
        value={day}
        onPick={setDay}
        mark={(d) => (
          <span className="marks">
            {due
              .get(d)
              ?.slice(0, 3)
              .map((t) => (
                <Mark key={t.id} ticket={t} />
              ))}
          </span>
        )}
      />
      {now.length > 0 && <p className="mut">{now.map((s) => s.name).join(', ')}</p>}
      {days.map((d) => (
        <section key={d}>
          <h3>
            {shortDate(d)} <span className="mut">{dayAway(d)}</span>
          </h3>
          {ends.get(d)?.map((p) => (
            <button type="button" key={p.id} className="line" {...press(() => go(`projects/${p.id}`))}>
              <ProjectMark project={p} />
              <span className="one grow">{p.name} ends</span>
            </button>
          ))}
          {due.get(d)?.map((t) => (
            <Line key={t.id} ticket={t} />
          ))}
          {!due.has(d) && !ends.has(d) && <p className="mut">Nothing is needed on this day.</p>}
        </section>
      ))}
      {undated.length > 0 && (
        <section>
          <h3>No date</h3>
          {undated.map((t) => (
            <Line key={t.id} ticket={t} />
          ))}
        </section>
      )}
    </div>
  );
}
const Mark = ({ ticket }: { ticket: Ticket }) => <ProjectMark project={useProject(ticket.project)} />;
