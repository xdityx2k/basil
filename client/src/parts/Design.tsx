// A design with the feedback pinned on it. Pressing anywhere on it leaves feedback on that spot.
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { Round } from '../../../shared/model.ts';
import { fullPicture, smallPicture, useWarm } from '../data/pictures.ts';
import type { Post } from '../data/talk.ts';
import { cx } from './basics.tsx';

interface Spot {
  x: number;
  y: number;
}
export const isPhone = (r: Round, phone?: boolean) => (phone && !r.wide) || (!!r.h && !!r.w && r.h > r.w * 1.5);

interface Props {
  round: Round;
  phone?: boolean;
  /** Feedback that points at a spot, in the order of its numbers. */
  pins: Post[];
  chosen: string;
  onChoose: (id: string) => void;
  /** Leave it out for people who may only look. */
  onAdd?: (text: string, spot: Spot) => void;
}
export function Design({ round: r, phone, pins, chosen, onChoose, onAdd }: Props) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const full = fullPicture(r);
  const isSharp = useWarm([full]);
  // The small copy says it is four times as large as it is, so it takes the same room as the full one.
  const picture = isSharp || r.wide ? { src: full } : { srcSet: `${smallPicture(r)} 0.25x` };
  const place = (e: MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    setSpot({ x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 });
  };
  return (
    <div className={cx('art', isPhone(r, phone) && 'ph')}>
      <div className={cx(onAdd && 'hit')} onClick={onAdd && place}>
        <img {...picture} alt={r.title} decoding="sync" draggable={false} />
      </div>
      {pins.map((p, i) => {
        const { x, y, ok } = p.feedback!;
        return (
          <button
            type="button"
            key={p.id}
            className={cx('pin', chosen === p.id && 'on', ok != null && 'kept')}
            style={{ left: `${x}%`, top: `${y}%` }}
            aria-label={`Feedback ${i + 1}: ${p.text}`}
            onClick={() => onChoose(p.id)}
          >
            {i + 1}
          </button>
        );
      })}
      {spot && (
        <>
          <span className="pin on" style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
            {pins.length + 1}
          </span>
          <PinForm
            key={`${spot.x} ${spot.y}`}
            spot={spot}
            onClose={() => setSpot(null)}
            onAdd={(text) => {
              setSpot(null);
              onAdd!(text, spot);
            }}
          />
        </>
      )}
    </div>
  );
}

function PinForm({ spot, onAdd, onClose }: { spot: Spot; onAdd: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const add = () => text.trim() && onAdd(text.trim());
  return (
    <form
      className={cx('pinf', spot.x > 50 && 'l')}
      style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <textarea
        ref={box}
        rows={2}
        aria-label="Feedback here"
        placeholder="What do you see here?"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey) return;
          e.preventDefault();
          add();
        }}
      />
      <div className="row">
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
        <span className="grow" />
        <button className="btn sml pri" disabled={!text.trim()}>
          Add
        </button>
      </div>
    </form>
  );
}
