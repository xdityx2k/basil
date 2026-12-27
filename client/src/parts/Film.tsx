// The revisions of a design in a row, oldest first, to go from one to another.
import { useEffect, useRef, type RefObject } from 'react';
import type { Round, Ticket } from '../../../shared/model.ts';
import { warmDesign } from '../data/pictures.ts';
import { feedbackOf, standingOf } from '../data/work.ts';
import { press } from '../nav.ts';
import { IconButton, Picture } from './basics.tsx';

interface Props {
  ticket: Ticket;
  rounds: Round[];
  at: number;
  onOpen: (r: Round) => void;
  /** Leave it out for people who may only look. */
  onAdd?: () => void;
}
export function Film({ ticket: t, rounds, at, onOpen, onAdd }: Props) {
  const strip = useRef<HTMLOListElement>(null);
  useCentred(strip, at);
  return (
    <div className="film">
      <ol ref={strip}>
        {rounds.map((r, i) => {
          const { state, words } = standingOf(r, i === rounds.length - 1, feedbackOf(r.id));
          return (
            <li key={r.id} className={`is-${state}`}>
              <button
                type="button"
                aria-label={`Revision ${i + 1}: ${words}`}
                aria-pressed={i === at}
                onPointerEnter={() => warmDesign(r)}
                {...press(() => onOpen(r))}
              >
                <Picture round={r} phone={t.phone && !r.wide} />
                <span>
                  <i />R{i + 1}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {onAdd && <IconButton icon="plus" label={`Share revision ${rounds.length + 1}`} onClick={onAdd} />}
    </div>
  );
}
function useCentred(strip: RefObject<HTMLElement | null>, at: number) {
  useEffect(() => {
    const box = strip.current!;
    const el = box.children[at] as HTMLElement | undefined;
    if (el) box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
  }, [strip, at]);
}
