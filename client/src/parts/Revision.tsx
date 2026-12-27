// The design a ticket is about: one revision large, and all of them under it.
import type { Round, Ticket } from '../../../shared/model.ts';
import { fullPicture } from '../data/pictures.ts';
import { patch, useLevel } from '../data/store.ts';
import type { Post } from '../data/talk.ts';
import { addFeedback } from '../data/work.ts';
import { go } from '../nav.ts';
import { Design } from './Design.tsx';
import { Film } from './Film.tsx';
import { Symbol } from './icons.tsx';
import { Editable } from './text.tsx';

interface Props {
  ticket: Ticket;
  rounds: Round[];
  open?: Round;
  pins: Post[];
  picked: string;
  onPick: (id: string) => void;
  onOpen: (r: Round) => void;
  onShare: () => void;
}
export function Revision({ ticket: t, rounds, open: r, pins, picked, onPick, onOpen, onShare }: Props) {
  const mayReview = useLevel('reviews') === 2;
  if (!r)
    return (
      <button type="button" className="first-rev" disabled={!mayReview} onClick={onShare}>
        <Symbol name="picture" size={26} />
        <b>{mayReview ? 'Share the first design' : 'No design yet'}</b>
        <span className="mut">
          {mayReview ? 'Paste a Figma link or add a picture. Feedback starts there.' : 'The first one will show here.'}
        </span>
      </button>
    );
  const n = rounds.indexOf(r) + 1;
  const upClose = () => go(`${t.id}~${n}`);
  return (
    <section className="revision">
      <header>
        <span className="r-no">R{n}</span>
        <Editable className="p-title" label="Revision title" value={r.title} onSave={(title) => patch('rounds', r.id, { title })} />
        <button type="button" className="btn" onClick={upClose}>
          <Symbol name="compare" size={16} />
          {n > 1 ? 'Compare' : 'Full size'}
        </button>
      </header>
      <div className="stand">
        {fullPicture(r) ? (
          <Design
            key={r.id}
            round={r}
            phone={t.phone}
            pins={pins}
            chosen={picked}
            onChoose={onPick}
            onAdd={mayReview ? (text, spot) => onPick(addFeedback(r, text, spot).id) : undefined}
          />
        ) : (
          <button type="button" className="ghost" onClick={upClose}>
            No picture yet. Open it to add one.
          </button>
        )}
      </div>
      <Film ticket={t} rounds={rounds} at={n - 1} onOpen={onOpen} onAdd={mayReview ? onShare : undefined} />
    </section>
  );
}
