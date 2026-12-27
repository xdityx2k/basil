// Every decision that came out of a round, and why, with the design that caused it.
import type { Round } from '../../../shared/model.ts';
import { warm } from '../data/pictures.ts';
import { longDay } from '../data/time.ts';
import { useDecisions, type Decision } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { cx, Picture } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';

export function DecisionLog() {
  const days = Map.groupBy(useDecisions(), (d) => longDay(d.round.at));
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
      {!days.size && <p className="empty">Write a decision on any iteration and it is kept here, with the design that caused it.</p>}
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
