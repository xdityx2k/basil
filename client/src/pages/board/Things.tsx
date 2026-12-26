// How each thing on a board looks. A thing is only drawn again when it changes itself.
import { memo, useEffect, useRef, useState } from 'react';
import type { Item, Note, ShapeId } from '../../../../shared/model.ts';
import { pageText, PAPERS } from '../../data/board.ts';
import { usePerson } from '../../data/people.ts';
import { safeImg } from '../../data/pictures.ts';
import { cx } from '../../parts/basics.tsx';
import { GrowingText } from '../../parts/text.tsx';
import { edit, FILLS, PENS, remove, setDesk } from './desk.ts';
import { curve, readPoints, sheetOf } from './gestures.ts';
import { StickerArt } from './stickers.tsx';

interface ThingProps {
  item: Item;
  chosen: boolean;
  editing: boolean;
  /** Set on shared boards: whose it is. */
  signed: boolean;
  /** Chosen alone, by someone who may change it. */
  grip: boolean;
}
export const Thing = memo(function Thing({ item: i, chosen, editing, signed, grip }: ThingProps) {
  if (i.kind === 'line')
    // Its path is set by drawLines, which knows where the things at both ends are.
    return (
      <svg data-id={i.id} className={cx('th line', chosen && 'chosen')} style={{ zIndex: i.z }}>
        <path data-line={i.id} className="hit" />
        <path data-line={i.id} className="ink" stroke={PENS[i.c ?? 0]} />
      </svg>
    );
  return (
    <div
      data-id={i.id}
      className={cx('th', i.kind, i.kind === 'shape' && `is-${i.shape}`, chosen && 'chosen')}
      style={{
        transform: `translate(${i.x}px, ${i.y}px)`,
        width: i.w || undefined,
        [i.kind === 'note' ? 'minHeight' : 'height']: i.h || undefined,
        zIndex: i.z,
        ...(i.kind === 'note' && { background: PAPERS[i.c ?? 0] ?? PAPERS[0] }),
        ...(i.kind === 'section' && { '--paper': PAPERS[i.c ?? 0] ?? PAPERS[0] }),
      }}
    >
      <Inside item={i} editing={editing} />
      {i.kind === 'note' && signed && <Signature who={i.by ?? ''} />}
      {grip && <i className="grip" data-grip />}
    </div>
  );
});
function Inside({ item: i, editing }: { item: Item; editing: boolean }) {
  switch (i.kind) {
    case 'draw': {
      const points = readPoints(i.pts);
      const { w, h } = sheetOf(points);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
          <path d={curve(points)} className="ink" stroke={PENS[i.c ?? 0]} />
        </svg>
      );
    }
    case 'sticker':
      return <StickerArt id={i.sticker ?? ''} />;
    case 'img':
      return <img src={safeImg(i.img)} alt="" draggable={false} />;
    case 'shape':
      return (
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d={OUTLINES[i.shape ?? 'round']} fill={FILLS[i.c ?? 0]} />
          </svg>
          <div className={cx('in-shape', i.c === FILLS.length - 1 && 'light')}>{editing ? <Writing item={i} /> : <p>{i.text}</p>}</div>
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
      return editing ? <Writing item={i} /> : <p className={sizeOf(i)}>{i.text || (i.kind === 'text' ? 'Text' : '')}</p>;
  }
}
const OUTLINES: Record<ShapeId, string> = {
  rect: 'M0 0H100V100H0Z',
  round: 'M0 0H100V100H0Z',
  oval: 'M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0Z',
  diamond: 'M50 0L100 50L50 100L0 50Z',
};
/** A few words are written large, and more words smaller. */
const sizeOf = ({ kind, text = '' }: Pick<Item, 'kind' | 'text'>) =>
  kind === 'text' ? '' : text.length < 26 ? 'xl' : text.length < 90 ? 'l' : '';

const NAMES: Partial<Record<Item['kind'], string>> = { note: 'Post-it', section: 'Name this section', shape: 'Text' };
function Writing({ item: i }: { item: Item }) {
  const [text, setText] = useState(i.text ?? '');
  const box = useRef<HTMLDivElement>(null);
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
  return (
    <div ref={box}>
      <GrowingText
        aria-label={NAMES[i.kind] ?? 'Text'}
        className={sizeOf({ kind: i.kind, text })}
        value={text}
        placeholder={i.kind === 'note' ? 'Write something' : (NAMES[i.kind] ?? 'Text')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey || i.kind === 'section'))) e.currentTarget.blur();
        }}
        onBlur={finish}
      />
    </div>
  );
}
const Signature = ({ who }: { who: string }) => <span className="sig">{usePerson()(who).first}</span>;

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
