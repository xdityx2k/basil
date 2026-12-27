// Choosing a day: the likely ones as pills, and any other from a month like the one in Apple's calendar.
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useBasil } from '../data/store.ts';
import { addDays, dayAway, dayOf, daysBetween, shortDate } from '../data/time.ts';
import { sprintsNow } from '../data/work.ts';
import { cx, IconButton } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { Menu } from './overlay.tsx';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const at = (day: string) => new Date(`${day}T12:00`);
/** 0 for Monday, 6 for Sunday. */
const weekday = (day: string) => (at(day).getDay() + 6) % 7;
const firstOf = (day: string) => `${day.slice(0, 8)}01`;
const stepMonth = (day: string, n: number) => {
  const d = at(firstOf(day));
  d.setMonth(d.getMonth() + n);
  return dayOf(d);
};

const dayName = (day: string) => at(day).toLocaleDateString('en-GB', { weekday: 'long' });

/** The days work is usually needed by, soonest first. */
function useLikely() {
  const sprint = sprintsNow(useBasil((s) => s.sprints)).find((s) => s.to > dayOf());
  const today = dayOf();
  const after = addDays(today, 2);
  const friday = addDays(today, (4 - weekday(today) + 7) % 7);
  const list = [
    { name: 'Today', day: today },
    { name: 'Tomorrow', day: addDays(today, 1) },
    { name: dayName(after), day: after },
    { name: 'Friday', day: friday },
    { name: 'Next Monday', day: addDays(today, 7 - weekday(today)) },
    ...(sprint ? [{ name: `End of ${sprint.name}`, day: sprint.to }] : []),
    { name: 'In two weeks', day: addDays(today, 14) },
  ];
  // The same day under two names is offered once.
  return list.filter((l, i) => list.findIndex((x) => x.day === l.day) === i).sort((x, y) => (x.day < y.day ? -1 : 1));
}

function Month({ value, onPick }: { value: string; onPick: (day: string) => void }) {
  const today = dayOf();
  const [month, setMonth] = useState(firstOf(value || today));
  const [way, setWay] = useState(1);
  const start = addDays(month, -weekday(month));
  const weeks = Math.ceil((weekday(month) + daysBetween(month, stepMonth(month, 1))) / 7);
  const turn = (n: number) => {
    setWay(n);
    setMonth(stepMonth(month, n));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const from = (e.target as HTMLElement).dataset.day;
    if (!step || !from) return;
    e.preventDefault();
    const to = addDays(from, step);
    if (firstOf(to) !== month) turn(step > 0 ? 1 : -1);
    const grid = e.currentTarget;
    requestAnimationFrame(() => grid.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus());
  };
  return (
    <div className="month">
      <header>
        <b className="grow">{at(month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b>
        <IconButton icon="back" size={16} label="Month before" onClick={() => turn(-1)} />
        <IconButton icon="next" size={16} label="Next month" onClick={() => turn(1)} />
      </header>
      <div className="week names" aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="week" key={month} style={{ '--way': way } as object} onKeyDown={onKeyDown}>
        {Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map((d) => (
          <button
            type="button"
            key={d}
            data-day={d}
            className={cx(d === today && 'now', d === value && 'on', firstOf(d) !== month && 'other', d < today && 'past')}
            aria-label={at(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            aria-pressed={d === value}
            onClick={() => onPick(d)}
          >
            {Number(d.slice(8))}
          </button>
        ))}
      </div>
    </div>
  );
}

interface PillsProps {
  value: string;
  /** An empty day takes the date away. */
  onChange: (day: string) => void;
}
/** A date in one press. Only the last pill opens a calendar, for any other day. */
export function DayPills({ value, onChange }: PillsProps) {
  const likely = useLikely();
  const other = value && !likely.some((l) => l.day === value) ? value : '';
  return (
    <div className="pills" role="group" aria-label="Needed by">
      {likely.map((l) => (
        <Pill key={l.day} on={l.day === value} title={shortDate(l.day)} onClick={() => onChange(l.day === value ? '' : l.day)}>
          {l.name}
        </Pill>
      ))}
      <Menu
        className={cx('pill', other && 'on')}
        button={
          <>
            <Symbol name="calendar" size={15} />
            {other ? shortDate(other) : 'Pick a date'}
          </>
        }
      >
        {(close) => <Month value={value} onPick={(day) => (onChange(day), close())} />}
      </Menu>
    </div>
  );
}
const Pill = ({ on, title, onClick, children }: { on: boolean; title: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={cx('pill', on && 'on')} aria-pressed={on} title={title} onClick={onClick}>
    {children}
  </button>
);

interface DayProps {
  value: string;
  onChange: (day: string) => void;
  /** What it is for: "Starts". */
  name: string;
}
/** Any day at all, straight from the calendar. */
export const DayPicker = ({ value, onChange, name }: DayProps) => (
  <Menu
    label={`${name}: ${shortDate(value)}`}
    button={
      <>
        <Symbol name="calendar" size={16} />
        {shortDate(value)}
      </>
    }
  >
    {(close) => <Month value={value} onPick={(day) => (onChange(day), close())} />}
  </Menu>
);

/** When something is needed by, as a chip that offers the likely days. */
export const DuePicker = ({ value = '', onChange }: { value?: string; onChange: (day: string) => void }) => (
  <Menu
    label={value ? `Needed by ${shortDate(value)}` : 'Needed by'}
    button={
      <>
        <Symbol name="calendar" size={16} />
        {value ? shortDate(value) : 'Needed by'}
      </>
    }
  >
    {() => (
      <div className="due-menu">
        <h3>Needed by {value && <span>{dayAway(value)}</span>}</h3>
        <DayPills value={value} onChange={onChange} />
      </div>
    )}
  </Menu>
);
