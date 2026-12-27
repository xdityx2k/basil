// Every decision, laid out like a magazine: what was decided, why, and whether it has happened since.
import type { Round } from '../../../shared/model.ts';
import { warmDesign } from '../data/pictures.ts';
import { usePerson } from '../data/people.ts';
import { dayMonth, dayOf, span } from '../data/time.ts';
import { useDecisions, useUndecided, type Decision } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { Avatar, cx, Picture, plural } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';

const OUTCOMES = { happened: 'happened', making: 'being made', waiting: 'not started' } as const;
const isOver = (d: Decision) => d.outcome === 'happened';
const open = (d: Decision) => ({ onPointerEnter: () => warmDesign(d.round), ...press(() => go(`${d.ticket.id}~${d.n}`)) });

export function Decisions() {
  const all = useDecisions();
  const undecided = useUndecided();
  const [lead, ...others] = all.filter(isOver);
  const ahead = all.filter((d) => !isOver(d));
  if (!all.length)
    return (
      <div className="page">
        <p className="empty">Write a decision on any revision and it is kept here, with the design that caused it.</p>
      </div>
    );
  return (
    <div className="page mag">
      <Summary all={all} />
      {ahead.length > 0 && (
        <section>
          <h2>Not there yet</h2>
          <div className="mag-grid">
            {ahead.map((d) => (
              <Story key={d.round.id} decision={d} />
            ))}
          </div>
        </section>
      )}
      {undecided.length > 0 && (
        <section>
          <h2>Still to be decided</h2>
          <ul className="mag-list">
            {undecided.map(({ ticket, round, words }) => (
              <li key={ticket.id}>
                <button type="button" {...press(() => go(ticket.id))}>
                  <Picture round={round} phone={ticket.phone && !round.wide} />
                  <span className="grow">
                    <b className="one">{ticket.title}</b>
                    <span className="mut">{words}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lead && (
        <section>
          <h2>What happened</h2>
          <Story decision={lead} big />
          <div className="mag-grid">
            {others.map((d) => (
              <Story key={d.round.id} decision={d} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** The whole story in one sentence, with a mark for every decision. */
function Summary({ all }: { all: Decision[] }) {
  const counts = Map.groupBy(all, (d) => d.outcome);
  const parts = (['happened', 'making', 'waiting'] as const).filter((o) => counts.has(o));
  return (
    <header>
      <p>
        {plural(all.length, 'decision')}.{' '}
        {parts.map((o, i) => (
          <span key={o} className={o}>
            {counts.get(o)!.length} {OUTCOMES[o]}
            {i < parts.length - 1 ? ', ' : '.'}
          </span>
        ))}
      </p>
      <div className="mag-marks">
        {parts.flatMap((o) =>
          counts
            .get(o)!
            .map((d) => <button type="button" key={d.round.id} className={o} title={d.round.dec} aria-label={d.round.dec} {...open(d)} />),
        )}
      </div>
    </header>
  );
}

function Story({ decision: d, big }: { decision: Decision; big?: boolean }) {
  const { round, ticket, next } = d;
  return (
    <button type="button" className={cx('story', big && 'big')} {...open(d)}>
      <span className="story-art">
        <Shot round={round} phone={ticket.phone} />
        {next ? <Shot round={next} phone={ticket.phone} /> : !isOver(d) && <Nothing decision={d} />}
      </span>
      <span className="story-text">
        <Outcome decision={d} />
        <strong>{round.dec}</strong>
        {round.why && <span className="why">{round.why}</span>}
        <span className="mut one">
          {ticket.title}, {dayMonth(dayOf(new Date(round.at)))}
        </span>
      </span>
    </button>
  );
}
/** A wide picture says more than the phone it was cut from. */
const Shot = ({ round, phone }: { round: Round; phone?: boolean }) => (
  <Picture round={round.wide ? { ...round, img: round.wide, thumb: '' } : round} phone={phone && !round.wide} />
);
/** The place where the next design will be. */
function Nothing({ decision: { ticket, outcome } }: { decision: Decision }) {
  const { first } = usePerson()(ticket.who);
  return (
    <span className="pic nothing">
      <Avatar who={ticket.who} size={36} />
      {!ticket.who ? 'Nobody has this yet' : outcome === 'making' ? `${first} is on it` : `Waiting for ${first}`}
    </span>
  );
}
function Outcome({ decision: { outcome, round, next, n } }: { decision: Decision }) {
  return (
    <span className={cx('came', outcome)}>
      {outcome === 'happened' ? <Symbol name="check" size={13} /> : <i />}
      {outcome !== 'happened'
        ? `${outcome === 'making' ? 'Being made' : 'Not started'}, decided ${span(round.at)} ago`
        : next
          ? `Happened in revision ${n + 1}, ${span(round.at, next.at)} later`
          : 'Happened'}
    </span>
  );
}
