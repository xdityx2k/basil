// The revision cycle of a ticket: every version of the design in order, what was said about each, and what came of it.
import { useEffect, useRef, useState } from 'react';
import type { Round, Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { fullPicture, warm } from '../data/pictures.ts';
import { patch, useBasil, useLevel } from '../data/store.ts';
import { ago, longDay } from '../data/time.ts';
import { addFeedback, feedbackOf, standingOf, useFeedback, useRounds } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { AddLine, cx, Picture } from './basics.tsx';
import { DecisionBox, FeedbackItem, rootsOf, Verdict } from './feedback.tsx';
import { Symbol } from './icons.tsx';
import { Editable } from './text.tsx';

export function Revisions({ ticket: t, onShare }: { ticket: Ticket; onShare: () => void }) {
  const rounds = useRounds(t.id);
  const mayReview = useLevel('reviews') === 2;
  // Until you choose another, the latest one is open, also when a new one arrives.
  const [chosen, setChosen] = useState('');
  const last = rounds.at(-1);
  if (!last)
    return (
      <section className="revs">
        <button type="button" className="first-rev" disabled={!mayReview} onClick={onShare}>
          <Symbol name="refresh" size={22} />
          <b>No revisions yet</b>
          <span className="mut">{mayReview ? 'Share the first design to start the cycle.' : 'The first design will show here.'}</span>
        </button>
      </section>
    );
  const open = rounds.find((r) => r.id === chosen) ?? last;
  return (
    <section className="revs">
      <header className="row">
        <h2>Revisions</h2>
        <Standing round={last} n={rounds.length} />
        <span className="grow" />
        {mayReview && (
          <button type="button" className="btn" onClick={onShare}>
            <Symbol name="plus" size={16} />
            Revision {rounds.length + 1}
          </button>
        )}
      </header>
      {rounds.length > 1 && <Track ticket={t} rounds={rounds} open={open} onOpen={(r) => setChosen(r === last ? '' : r.id)} />}
      <Revision key={open.id} ticket={t} round={open} n={rounds.indexOf(open) + 1} latest={open === last} />
    </section>
  );
}

function Standing({ round, n }: { round: Round; n: number }) {
  const { state, words } = standingOf(round, true, useFeedback(round.id));
  return (
    <span className={cx('standing', `is-${state}`)}>
      R{n} · {words}
    </span>
  );
}

/** The whole cycle in one row: each version, and what came of it. */
function Track({ ticket: t, rounds, open, onOpen }: { ticket: Ticket; rounds: Round[]; open: Round; onOpen: (r: Round) => void }) {
  const row = useRef<HTMLOListElement>(null);
  useBasil((s) => s.feedback);
  // A long cycle opens at its end.
  useEffect(() => {
    row.current!.scrollLeft = row.current!.scrollWidth;
  }, [rounds.length]);
  return (
    <ol className="track" ref={row}>
      {rounds.map((r, i) => {
        const { state, words } = standingOf(r, i === rounds.length - 1, feedbackOf(r.id));
        return (
          <li key={r.id} className={`is-${state}`}>
            <button
              type="button"
              aria-pressed={r === open}
              aria-label={`Revision ${i + 1}: ${words}`}
              onPointerEnter={() => warm(r)}
              {...press(() => onOpen(r))}
            >
              <Picture round={r} phone={t.phone && !r.wide} />
              <b>R{i + 1}</b>
              <span className="one">{words}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** One version: the design, and everything said about it beside it. */
function Revision({ ticket: t, round: r, n, latest }: { ticket: Ticket; round: Round; n: number; latest: boolean }) {
  const feedback = useFeedback(r.id);
  const person = usePerson();
  const mayReview = useLevel('reviews') === 2;
  const roots = rootsOf(feedback);
  const src = fullPicture(r);
  return (
    <div className="rv">
      <button type="button" className="design-pic" aria-label={`Open revision ${n} full size`} {...press(() => go(`${t.id}~${n}`))}>
        {src ? (
          <img className={cx(t.phone && !r.wide && 'ph')} src={src} alt={r.title} decoding="sync" draggable={false} />
        ) : (
          <span className="mut">No picture yet. Open it to add one.</span>
        )}
        <span className="full">
          <Symbol name="compare" size={15} />
          Open to pin feedback{n > 1 && ' or compare'}
        </span>
      </button>
      <fieldset disabled={!mayReview}>
        <span className="mut" title={longDay(r.at)}>
          Revision {n}, {person(r.by || t.who).first}, {ago(r.at)}
        </span>
        <Editable className="p-title" label="Revision title" value={r.title} onSave={(title) => patch('rounds', r.id, { title })} />
        <Editable
          multiline
          className="mut"
          label="What this revision shows"
          placeholder="What does this revision show?"
          value={r.what}
          onSave={(what) => patch('rounds', r.id, { what })}
        />
        <div className="fbs">
          {roots.map((f, i) => (
            <FeedbackItem key={f.id} feedback={f} n={i + 1} replies={feedback.filter((x) => x.re === f.id)} />
          ))}
          {mayReview && <AddLine button="Send" placeholder="Share feedback" onAdd={(text) => addFeedback(r, text)} />}
        </div>
        <DecisionBox round={r} />
        {latest && mayReview && (
          <div className="row tight verdict">
            <Verdict ticket={t} round={r} n={n} />
          </div>
        )}
      </fieldset>
    </div>
  );
}
