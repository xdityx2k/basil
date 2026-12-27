// How many revisions a design has been through, and where the latest one stands, small enough for a card or a line.
import { useBasil } from '../data/store.ts';
import { feedbackOf, standingOf, useRounds } from '../data/work.ts';
import { cx } from './basics.tsx';

/** More than this and the first ones are left out. The number still tells. */
const SHOWN = 8;
/** A bar for every revision, coloured by what came of it. `short` leaves out the words. */
export function Cycles({ ticket, short }: { ticket: string; short?: boolean }) {
  const rounds = useRounds(ticket);
  // How the latest one stands depends on what was said about it.
  useBasil((s) => s.feedback);
  const last = rounds.at(-1);
  if (!last) return null;
  const { state, words } = standingOf(last, true, feedbackOf(last.id));
  const says = `Revision ${rounds.length}, ${words.toLowerCase()}`;
  return (
    <span className="cycles" title={says}>
      <span className="ticks" aria-hidden="true">
        {rounds.slice(-SHOWN).map((r) => (
          <i key={r.id} className={cx(r === last && `is-${state}`)} />
        ))}
      </span>
      <b>R{rounds.length}</b>
      {!short && <span className="one">{words}</span>}
    </span>
  );
}
