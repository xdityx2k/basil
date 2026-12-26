// Choosing a day, the way Apple's calendar does it: the likely days first, then the month.
import { useState, type KeyboardEvent } from 'react';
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

function useLikely() {
  const sprint = sprintsNow(useBasil((s) => s.sprints)).find((s) => s.to > dayOf());
  const today = dayOf();
  const list = [
    { name: 'Today', day: today },
    { name: 'Tomorrow', day: addDays(today, 1) },
    { name: 'Day after', day: addDays(today, 2) },
    { name: 'Next Monday', day: addDays(today, 7 - weekday(today)) },
    ...(sprint ? [{ name: `End of ${sprint.name}`, day: sprint.to }] : []),
    { name: 'In two weeks', day: addDays(today, 14) },
  ];
  // The same day under two names is offered once.
  return list.filter((l, i) => list.findIndex((x) => x.day === l.day) === i);
}

export function Calendar({ value, onPick }: { value: string; onPick: (day: string) => void }) {
  const today = dayOf();
  const likely = useLikely();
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
    <div className="cal">
      <ul>
        {likely.map((l) => (
          <li key={l.name}>
            <button type="button" className={cx('mi', l.day === value && 'on')} onClick={() => onPick(l.day)}>
              <span className="grow">{l.name}</span>
              <span className="mut">{shortDate(l.day)}</span>
            </button>
          </li>
        ))}
      </ul>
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
    </div>
  );
}

interface DayProps {
  value?: string;
  onChange: (day: string) => void;
  /** What it says while no day is chosen, and what it is for. */
  name: string;
  /** What the button says while there is no date. */
  none?: string;
  /** Whether it can be emptied again. */
  fixed?: boolean;
  disabled?: boolean;
}
export const DayPicker = ({ value = '', onChange, name, none = name, fixed, disabled }: DayProps) => (
  <Menu
    disabled={disabled}
    label={value ? `${name}: ${shortDate(value)}` : name}
    button={
      <>
        <Symbol name="calendar" size={16} />
        {value ? shortDate(value) : none}
      </>
    }
  >
    {(close) => {
      const pick = (day: string) => {
        onChange(day);
        close();
      };
      return (
        <>
          <Calendar value={value} onPick={pick} />
          {value && !fixed && (
            <div className="cal-foot">
              <span className="grow mut">{dayAway(value)}</span>
              <button type="button" className="ghost" onClick={() => pick('')}>
                No date
              </button>
            </div>
          )}
        </>
      );
    }}
  </Menu>
);
