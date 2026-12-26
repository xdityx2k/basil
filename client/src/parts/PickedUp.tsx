// Whether anyone has picked a ticket up, and how long it has been where it is.
import { pickedAt, stageOf, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { useLevel } from '../data/store.ts';
import { dayOf, longDay, shortDate, span } from '../data/time.ts';
import { handTo, isWaiting, pickUp, stageSince } from '../data/work.ts';
import { toast } from '../nav.ts';
import { Avatar, cx } from './basics.tsx';
import { Symbol } from './icons.tsx';

const pickUpAndSay = (t: Ticket) => toast(`You picked up ${t.title}`, 'Undo', pickUp(t));

export const PickUpButton = ({ ticket: t, small }: { ticket: Ticket; small?: boolean }) => (
  <button type="button" className={cx('btn', small ? 'sml' : 'pri')} onClick={() => pickUpAndSay(t)}>
    Pick up
  </button>
);

/** The strip at the top of a ticket. */
export function PickedUp({ ticket: t }: { ticket: Ticket }) {
  const person = usePerson();
  const isDesigner = useLevel('tickets') === 2;
  const picked = pickedAt(t);
  const stage = stageOf(t.stage).name;
  if (t.stage === 'done')
    return (
      <div className="pu">
        <Symbol name="check" weight={2.4} />
        <p className="grow">
          <b>Handed off</b>
          <span className="mut">
            {longDay(stageSince(t))}
            {picked && t.log?.length ? `, ${span(picked, stageSince(t))} after it was picked up` : ''}
          </span>
        </p>
      </div>
    );
  if (!picked)
    return (
      <div className="pu open">
        <Avatar who="" size={32} />
        <p className="grow">
          <b>Not picked up yet</b>
          <span className="mut">
            Waiting for {span(t.at)}
            {t.who && `. Meant for ${person(t.who).first}`}
          </span>
        </p>
        {isDesigner && <PickUpButton ticket={t} />}
      </div>
    );
  return (
    <div className="pu">
      <Avatar who={t.who} size={32} />
      <p className="grow">
        <b>{person(t.who).first} is on it</b>
        <span className="mut">
          Picked up {span(picked)} ago. {stage} for {span(stageSince(t))}
        </span>
      </p>
      {isDesigner && (
        <button type="button" className="btn" onClick={() => toast('Back with the ones to pick up', 'Undo', handTo(t, ''))}>
          Put back
        </button>
      )}
    </div>
  );
}

/** The same in a few words, for a card or a row. */
export function PickedUpWord({ ticket: t }: { ticket: Ticket }) {
  if (t.stage === 'done') return null;
  return isWaiting(t) ? (
    <span className="np nw">Not picked up</span>
  ) : (
    <span className="mut nw" title={`${stageOf(t.stage).name} for ${span(stageSince(t))}`}>
      {span(stageSince(t))}
    </span>
  );
}
export const Due = ({ ticket: t }: { ticket: Ticket }) =>
  t.due && t.stage !== 'done' ? (
    <span className={cx('nw', t.due < dayOf() ? 'red' : 'mut')}>
      {t.due < dayOf() ? `Was due ${shortDate(t.due)}` : `By ${shortDate(t.due)}`}
    </span>
  ) : null;
