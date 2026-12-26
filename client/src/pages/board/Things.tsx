// How each thing on a board looks. A thing is only drawn again when it changes itself.
import { memo, useEffect, useRef, useState } from 'react';
import type { Item, Note } from '../../../../shared/model.ts';
import { pageText, PAPERS } from '../../data/board.ts';
import { usePerson } from '../../data/people.ts';
import { safeImg } from '../../data/pictures.ts';
import { cx } from '../../parts/basics.tsx';
import { GrowingText } from '../../parts/text.tsx';
import { edit, PENS, remove, setDesk } from './desk.ts';
import { curve, readPoints, sheetOf } from './gestures.ts';
import { StickerArt } from './stickers.tsx';

interface ThingProps {
  item: Item;
  chosen: boolean;
  editing: boolean;
  /** Set on the team's board: whose it is. */
  signed: boolean;
  /** Chosen alone, by someone who may change it. */
  grip: boolean;
}
export const Thing = memo(function Thing({ item: i, chosen, editing, signed, grip }: ThingProps) {
  return (
    <div
      data-id={i.id}
      className={cx('th', i.kind, chosen && 'chosen')}
      style={{
        transform: `translate(${i.x}px, ${i.y}px)`,
        width: i.w || undefined,
        [i.kind === 'note' ? 'minHeight' : 'height']: i.h || undefined,
        zIndex: i.z,
        ...(i.kind === 'note' && { background: PAPERS[i.c ?? 0] ?? PAPERS[0] }),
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
    default:
      return editing ? <Writing item={i} /> : <p className={sizeOf(i)}>{i.text || (i.kind === 'text' ? 'Text' : '')}</p>;
  }
}
/** A few words are written large, and more words smaller. */
const sizeOf = ({ kind, text = '' }: Pick<Item, 'kind' | 'text'>) =>
  kind === 'text' ? '' : text.length < 26 ? 'xl' : text.length < 90 ? 'l' : '';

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
        aria-label={i.kind === 'note' ? 'Post-it' : 'Text'}
        className={sizeOf({ kind: i.kind, text })}
        value={text}
        placeholder={i.kind === 'note' ? 'Write something' : 'Text'}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) e.currentTarget.blur();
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
