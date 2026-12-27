// How each thing on a board looks. A thing is only drawn again when it changes itself.
import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { STAGES, type Item, type Note, type ShapeId } from '../../../../shared/model.ts';
import { pageText, PAPERS } from '../../data/board.ts';
import { usePerson } from '../../data/people.ts';
import { safeImg } from '../../data/pictures.ts';
import { useBasil } from '../../data/store.ts';
import { statusOf, useTicket } from '../../data/work.ts';
import { Avatar, cx, Ring } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { GrowingText } from '../../parts/text.tsx';
import { Reactions } from '../../thread/Reactions.tsx';
import { edit, remove } from './commands.ts';
import { FILLS, PENS, setDesk } from './desk.ts';
import { putNext } from './hands/make.ts';
import { readPoints, sheetOf, strokeOf } from './ink.ts';
import { fontOf, looksOf } from './looks.ts';
import { StickerArt } from './stickers.tsx';

interface ThingProps {
  item: Item;
  chosen: boolean;
  editing: boolean;
  /** Set on shared boards, where it matters whose it is and what others think of it. */
  shared: boolean;
}
export const Thing = memo(function Thing({ item: i, chosen, editing, shared }: ThingProps) {
  if (i.kind === 'line') return <Connector item={i} chosen={chosen} />;
  const paper = PAPERS[i.c ?? 0] ?? PAPERS[0];
  return (
    <div
      data-id={i.id}
      className={cx(
        'th',
        i.kind === 'card' ? 'ticket-card' : i.kind,
        i.kind === 'shape' && `is-${i.shape}`,
        chosen && 'chosen',
        i.lock && 'locked',
      )}
      style={{ ...looksOf(i), zIndex: i.z, ...(['note', 'section'].includes(i.kind) && { '--paper': paper }) } as CSSProperties}
    >
      <Inside item={i} editing={editing} />
      {shared && i.kind === 'note' && <Signature who={i.by ?? ''} />}
      {shared && (
        <span className="own">
          <Reactions on={i.id} />
        </span>
      )}
    </div>
  );
});
/** Its path is set by drawLines, which knows where the things at both ends are. */
const Connector = ({ item: i, chosen }: { item: Item; chosen: boolean }) => (
  <svg data-id={i.id} className={cx('th wire', chosen && 'chosen')} style={{ zIndex: i.z }}>
    <path data-line={i.id} className="hit" />
    <path
      data-line={i.id}
      className="ink"
      stroke={PENS[i.c ?? 0]}
      strokeWidth={i.thick ?? 3}
      strokeDasharray={i.dash ? `${(i.thick ?? 3) * 2.6} ${(i.thick ?? 3) * 2.6}` : undefined}
    />
  </svg>
);

function Inside({ item: i, editing }: { item: Item; editing: boolean }) {
  switch (i.kind) {
    case 'draw':
      return <Stroke item={i} />;
    case 'sticker':
      return <StickerArt id={i.sticker ?? ''} />;
    case 'img':
      return <img src={safeImg(i.img)} alt="" draggable={false} />;
    case 'card':
      return <TicketCard id={i.t ?? ''} />;
    case 'shape':
      return (
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d={OUTLINES[i.shape ?? 'round']} fill={FILLS[i.c ?? 0]} />
          </svg>
          <div className={cx('in-shape', i.c === FILLS.length - 1 && 'light')}>
            <Words item={i} editing={editing} />
          </div>
        </>
      );
    case 'section':
      return (
        <>
          <div className="s-name" data-handle>
            {editing ? <Writing item={i} /> : <p>{i.text || 'Section'}</p>}
          </div>
          <i className="s-edge" data-handle />
        </>
      );
    default:
      return <Words item={i} editing={editing} />;
  }
}
const Stroke = memo(function Stroke({ item: { pts, brush = 'pen', c = 0, thick = 4 } }: { item: Item }) {
  const points = readPoints(pts);
  const { w, h } = sheetOf(points);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <path d={strokeOf(points)} className={`ink b-${brush}`} stroke={PENS[c]} strokeWidth={thick} />
    </svg>
  );
});
export const OUTLINES: Record<ShapeId, string> = {
  rect: 'M0 0H100V100H0Z',
  round: 'M0 0H100V100H0Z',
  oval: 'M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0Z',
  diamond: 'M50 0L100 50L50 100L0 50Z',
  triangle: 'M50 0L100 100H0Z',
  arrow: 'M0 27H60V0L100 50L60 100V73H0Z',
  star: 'M50 0L61.8 35.8L100 38.2L70.4 61.8L80.9 100L50 78L19.1 100L29.6 61.8L0 38.2L38.2 35.8Z',
  bubble: 'M8 0H92Q100 0 100 8V70Q100 78 92 78H42L22 100V78H8Q0 78 0 70V8Q0 0 8 0Z',
  hexagon: 'M25 0H75L100 50L75 100H25L0 50Z',
};

const styleOf = ({ mark = '', align }: Item): CSSProperties => ({
  textAlign: align,
  fontWeight: mark.includes('b') ? 800 : undefined,
  fontStyle: mark.includes('i') ? 'italic' : undefined,
  textDecoration: mark.includes('u') ? 'underline' : undefined,
});
function Words({ item: i, editing }: { item: Item; editing: boolean }) {
  if (editing) return <Writing item={i} />;
  return <p style={styleOf(i)}>{i.text || (i.kind === 'text' ? 'Text' : '')}</p>;
}
const NAMES: Partial<Record<Item['kind'], string>> = { note: 'Write something', section: 'Name this section', shape: 'Text' };
function Writing({ item: i }: { item: Item }) {
  const [text, setText] = useState(i.text ?? '');
  const box = useRef<HTMLDivElement>(null);
  const label = NAMES[i.kind] ?? 'Text';
  useEffect(() => {
    const el = box.current!.querySelector('textarea')!;
    el.focus({ preventScroll: true });
    el.select();
  }, []);
  /** Leaving is what saves it, however you leave. */
  const finish = () => {
    const next = text.trim();
    if (i.kind === 'text' && !next) return remove([i.id]);
    if (next !== (i.text ?? '')) edit([i.id], () => ({ text: next }));
    setDesk({ editing: '' });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    const isDone = e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey || i.kind === 'section'));
    if (isDone) e.currentTarget.blur();
    if (e.key === 'Tab' && i.kind === 'note') {
      e.preventDefault();
      e.currentTarget.blur();
      putNext(i);
    }
  };
  return (
    <div ref={box} className="writing" style={{ '--fs': `${fontOf(i, text)}px` } as CSSProperties}>
      <GrowingText
        aria-label={label}
        style={styleOf(i)}
        value={text}
        placeholder={label}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={finish}
      />
    </div>
  );
}
const Signature = ({ who }: { who: string }) => <span className="sig">{usePerson()(who).first}</span>;

/** A ticket on the board. It always shows how the ticket is now. */
function TicketCard({ id }: { id: string }) {
  const ticket = useTicket(id);
  const project = useBasil((s) => s.projects.find((p) => p.id === ticket?.project));
  if (!ticket) return <p className="mut">This ticket was deleted.</p>;
  return (
    <>
      <span className="row tight mut">
        <Symbol name="ticket" size={15} />
        {ticket.no}
        {project && `, ${project.name}`}
      </span>
      <b>{ticket.title}</b>
      <span className="row tight">
        <Ring stage={statusOf(ticket)} />
        <span className="grow">{STAGES.find((s) => s.id === ticket.stage)?.name}</span>
        <Avatar who={ticket.who} size={24} />
      </span>
    </>
  );
}

/** A longer note, as a sheet of paper. */
export const Page = memo(function Page({ note: n, x, y, chosen }: { note: Note; x: number; y: number; chosen: boolean }) {
  const lines = n.blocks.filter((b) => b.x).slice(0, 9);
  return (
    <div data-id={n.id} className={cx('th page-card', chosen && 'chosen')} style={{ transform: `translate(${x}px, ${y}px)` }}>
      <b>{n.title || (pageText(n) ? 'Untitled' : 'New page')}</b>
      {lines.map((b) => (
        <span key={b.k} className={`l-${b.t}`}>
          {b.x}
        </span>
      ))}
    </div>
  );
});
