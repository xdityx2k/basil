import type { Ticket } from '../../../shared/model.ts';
import { dayOf, dayMonth } from '../data/time.ts';
import { cx } from './basics.tsx';

/** When a ticket is needed. Red once that day has passed. */
export const Due = ({ ticket: t }: { ticket: Ticket }) =>
  t.due && t.stage !== 'done' ? <span className={cx('due nw', t.due < dayOf() ? 'red' : 'mut')}>{dayMonth(t.due)}</span> : null;
