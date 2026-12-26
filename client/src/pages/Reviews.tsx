// Every design under review, and every decision that came out of one.
import { useState } from 'react';
import type { Round, Ticket } from '../../../shared/model.ts';
import { warm } from '../data/pictures.ts';
import { useBasil } from '../data/store.ts';
import { longDay } from '../data/time.ts';
import { coverOf, roundWord, useDecisions, useFeedback, useRounds, type Decision } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { Bar, cx, Picture, Segments } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { NextRound } from './NextRound.tsx';

type Tab = 'reviews' | 'decisions';
const TABS: { id: Tab; name: string }[] = [
  { id: 'reviews', name: 'Reviews' },
  { id: 'decisions', name: 'Decisions' },
];

export function Reviews({ tab }: { tab: Tab }) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  return (
    <>
      <Bar start={<Segments label="Show" value={tab} options={TABS} onChange={go} />}>
        {tab === 'reviews' ? (
          <button type="button" className="btn pri" onClick={() => setAdding(true)}>
            Start a review
          </button>
        ) : (
          <div className="find in">
            <Symbol name="search" size={16} />
            <input placeholder="Search" aria-label="Search decisions" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        )}
      </Bar>
      <div className="body">{tab === 'reviews' ? <ReviewList /> : <DecisionLog query={query.trim().toLowerCase()} />}</div>
      {adding && <NextRound onClose={() => setAdding(false)} />}
    </>
  );
}

function ReviewList() {
  const rounds = useBasil((s) => s.rounds);
  const started = new Set(rounds.map((r) => r.t));
  const all = useBasil((s) => s.tickets).filter((t) => started.has(t.id));
  const waiting = all.filter((t) => t.stage === 'feedback');
  const rest = all.filter((t) => t.stage !== 'feedback');
  return (
    <div className="page wide">
      {waiting.length > 0 && (
        <section>
          <h2>Waiting for feedback</h2>
          <div className="shots">
            {waiting.map((t) => (
              <Shot key={t.id} ticket={t} />
            ))}
          </div>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h2>Everything else</h2>
          <div className="shots small">
            {rest.map((t) => (
              <Shot key={t.id} ticket={t} />
            ))}
          </div>
        </section>
      )}
      {!all.length && <p className="empty">Add a picture or a Figma frame to a ticket and its review opens here.</p>}
    </div>
  );
}
function Shot({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  const last = rounds.at(-1)!;
  const feedback = useFeedback(last.id);
  return (
    <button type="button" className="shot" onPointerEnter={() => warm(last)} {...press(() => go(`${t.id}~${rounds.length}`))}>
      <Picture round={coverOf(rounds)} phone={t.phone} />
      <span className="cap">
        <b>{t.title}</b>
        <span className="mut">
          Round {rounds.length}, {roundWord(last, true, feedback).toLowerCase()}
        </span>
      </span>
    </button>
  );
}

function DecisionLog({ query }: { query: string }) {
  const all = useDecisions();
  const shown = all.filter((d) => `${d.round.dec} ${d.round.why} ${d.ticket.title}`.toLowerCase().includes(query));
  const days = Map.groupBy(shown, (d) => longDay(d.round.at));
  return (
    <div className="page log">
      {[...days].map(([day, decisions]) => (
        <section key={day}>
          <time className="mut">{day}</time>
          <div>
            {decisions.map((d) => (
              <DecisionRow key={d.round.id} decision={d} />
            ))}
          </div>
        </section>
      ))}
      {!shown.length && (
        <p className="empty">
          {all.length ? 'No decisions match.' : 'Write a decision on any round and it will be kept here, with the design that caused it.'}
        </p>
      )}
    </div>
  );
}
function DecisionRow({ decision: { round, ticket, n, next } }: { decision: Decision }) {
  const picture = (r: Round) => <Picture round={r.wide ? { ...r, img: r.wide, thumb: '' } : r} phone={ticket.phone && !r.wide} />;
  return (
    <button type="button" onPointerEnter={() => warm(round)} {...press(() => go(`${ticket.id}~${n}`))}>
      <span className="txt">
        <b>{round.dec}</b>
        {round.why && <span>{round.why}</span>}
        <span className="mut">
          {ticket.title}, round {n}
        </span>
      </span>
      <span className={cx('ba', next && 'both')}>
        {picture(round)}
        {next && (
          <>
            <Symbol name="next" size={16} />
            {picture(next)}
          </>
        )}
      </span>
    </button>
  );
}
