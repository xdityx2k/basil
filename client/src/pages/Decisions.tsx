// Every decision that came out of a round, and why, with the design that caused it.
import type { Round } from '../../../shared/model.ts';
import { warm } from '../data/pictures.ts';
import { longDay } from '../data/time.ts';
import { useDecisions, type Decision } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { cx, Picture } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';

export function DecisionLog({ query }: { query: string }) {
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
          {all.length
            ? 'No decisions match.'
            : 'Write a decision on any iteration and it will be kept here, with the design that caused it.'}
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
          {ticket.title}, iteration {n}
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
