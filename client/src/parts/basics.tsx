// The small pieces every screen is built from.
import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import {
  healthName,
  STAGES,
  teamOf,
  type Health,
  type Project,
  type Round,
  type Tag as TagDoc,
  type Ticket,
  type Who,
} from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { isEarly, smallPicture } from '../data/pictures.ts';
import { useTags } from '../data/work.ts';
import { compose, press, search } from '../nav.ts';
import { Symbol, type SymbolName } from './icons.tsx';
import { MeMenu } from './MeMenu.tsx';

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

export const IconButton = ({
  icon,
  label,
  size,
  className,
  ...rest
}: { icon: SymbolName; label: string; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={cx('ib', className)} aria-label={label} title={label} {...rest}>
    <Symbol name={icon} size={size} />
  </button>
);

/** Search, New and you. The sidebar has its own. */
export const Corner = () => (
  <span className="corner">
    <IconButton icon="search" label="Search" onClick={search} />
    <IconButton icon="plus" label="New" onClick={() => compose()} />
    <MeMenu />
  </span>
);

/** The top strip every screen shares. */
export const Bar = ({
  title,
  sub,
  start,
  onBack,
  children,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  start?: ReactNode;
  onBack?: () => void;
  children?: ReactNode;
}) => (
  <header className="bar">
    {onBack && <IconButton icon="back" label="Back" className="back" onClick={onBack} />}
    {start}
    {title && (
      <div className="t">
        <h1>{title}</h1>
        {sub && <span className="mut">{sub}</span>}
      </div>
    )}
    <span className="grow" />
    {children}
    <Corner />
  </header>
);

export function Avatar({ who, size = 24 }: { who: Who; size?: number }) {
  const p = usePerson()(who);
  if (!who) return <span className="av nobody" title="No one has this yet" style={{ width: size, height: size }} />;
  return <img className="av" src={`faces/${p.face}.webp`} title={p.name} alt={p.name} width={size} height={size} draggable={false} />;
}

/** A stage as a small circle that fills up. It is dashed while nobody has picked the work up. */
export function Ring({ stage, size = 15 }: { stage: string; size?: number }) {
  const step = Math.max(
    0,
    STAGES.findIndex((s) => s.id === stage),
  );
  const done = step === STAGES.length - 1;
  return (
    <svg className={`ring s${step}`} width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r="6.4"
        fill={done ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeDasharray={stage === 'waiting' ? '2 2.02' : undefined}
      />
      {done && (
        <path d="m5.2 8.2 2 2 3.7-4.2" fill="none" stroke="var(--bg)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {step > 0 && !done && (
        <circle
          cx="8"
          cy="8"
          r="1.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          pathLength={100}
          strokeDasharray={`${step * 25} 100`}
          transform="rotate(-90 8 8)"
        />
      )}
    </svg>
  );
}

/** People in a row, overlapping a little. */
export const Avatars = ({ who, size = 24, most = 5 }: { who: Who[]; size?: number; most?: number }) => (
  <span className="avs">
    {who.slice(0, most).map((w) => (
      <Avatar key={w} who={w} size={size} />
    ))}
    {who.length > most && (
      <span className="av" style={{ width: size, height: size, fontSize: Math.max(11, size * 0.4) }}>
        +{who.length - most}
      </span>
    )}
  </span>
);

export const ProjectMark = ({ project }: { project?: Pick<Project, 'c'> }) => (
  <i className={cx('pm', project ? `c${project.c}` : 'none-yet')} aria-hidden="true" />
);
export const HealthMark = ({ health, children }: { health: Health; children?: ReactNode }) => (
  <span className={`health h-${health}`}>
    <i />
    {children ?? healthName(health)}
  </span>
);

/** How many tickets of a group are handed off. */
export function Progress({ tickets }: { tickets: Ticket[] }) {
  const done = tickets.filter((t) => t.stage === 'done').length;
  return (
    <span className="progress" role="img" aria-label={`${done} of ${tickets.length} done`}>
      <span>
        <i style={{ transform: `scaleX(${tickets.length ? done / tickets.length : 0})` }} />
      </span>
      <small className="mut">
        {done}/{tickets.length}
      </small>
    </span>
  );
}

export const TeamName = ({ id }: { id?: string }) => (
  <span className="tag">
    <i className={`c${teamOf(id).c}`} />
    {teamOf(id).name}
  </span>
);
export const Tag = ({ tag }: { tag: TagDoc }) => (
  <span className="tag">
    <i className={`c${tag.c}`} />
    {tag.name}
  </span>
);
export function Tags({ ids }: { ids?: string[] }) {
  const tags = useTags(ids);
  return tags.length ? (
    <span className="tags">
      {tags.map((t) => (
        <Tag key={t.id} tag={t} />
      ))}
    </span>
  ) : null;
}

export const Check = ({ on, label, onClick }: { on?: boolean; label: string; onClick: () => void }) => (
  <button type="button" className="check" role="checkbox" aria-checked={!!on} aria-label={label} onClick={onClick}>
    <span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
      </svg>
    </span>
  </button>
);
export const Switch = ({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) => (
  <button type="button" className="sw" role="switch" aria-checked={on} aria-label={label} onClick={onClick} />
);

export function Segments<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { id: T; name: string; icon?: SymbolName }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(value);
  // The light patch slides over from whichever was on.
  useLayoutEffect(() => {
    if (before.current === value) return;
    const [from, to] = [before.current, value].map((id) => box.current!.children[options.findIndex((o) => o.id === id)] as HTMLElement);
    before.current = value;
    if (!from || !to) return;
    const start = `translateX(${from.offsetLeft - to.offsetLeft}px) scaleX(${from.offsetWidth / to.offsetWidth})`;
    to.animate([{ transform: start }, { transform: 'none' }], {
      duration: 280,
      easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)',
      pseudoElement: '::before',
    });
  }, [value, options]);
  return (
    <div className="seg" role="group" aria-label={label} ref={box}>
      {options.map((o) => (
        <button
          type="button"
          key={o.id}
          className={cx(o.id === value && 'on')}
          aria-pressed={o.id === value}
          aria-label={o.name}
          title={o.icon && o.name}
          {...press(() => onChange(o.id))}
        >
          {o.icon ? <Symbol name={o.icon} size={17} /> : o.name}
        </button>
      ))}
    </div>
  );
}

/** A design, small. Tall screens are shown from the top. */
export function Picture({ round, phone, className }: { round?: Round; phone?: boolean; className?: string }) {
  const src = smallPicture(round);
  const tall = phone || (!!round?.h && !!round.w && round.h > round.w * 1.5);
  return (
    <span className={cx('pic', tall && 'tall', tall && round?.low && 'low', !src && 'blank', className)}>
      {src ? <img src={src} alt="" loading={isEarly(src) ? 'eager' : 'lazy'} decoding="sync" draggable={false} /> : 'No picture yet'}
    </span>
  );
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One line to add something. Enter saves it and leaves the line ready for the next. */
export function AddLine({ placeholder, onAdd, button }: { placeholder: string; onAdd: (text: string) => void; button?: string }) {
  const [text, setText] = useState('');
  const ready = !!text.trim();
  return (
    <form
      className={button ? 'field' : 'add'}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onAdd(text.trim());
        setText('');
      }}
    >
      {!button && (
        <span className="plus">
          <Symbol name="plus" size={17} />
        </span>
      )}
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="done"
      />
      {(button || ready) && (
        <button className={cx('btn sml', ready && 'pri')} disabled={!ready}>
          {button ?? 'Add'}
        </button>
      )}
    </form>
  );
}

export function Loading() {
  return (
    <div className="load" role="status">
      <img className="icon" src="icons/basil.webp" width={72} height={72} alt="" />
      <span className="vh">Opening Basil</span>
    </div>
  );
}
