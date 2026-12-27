// The end of a revision's conversation: approve the design, or ask for another revision. This is what turns the cycle.
import type { Round, Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { get, patch, useLevel } from '../data/store.ts';
import { ago, now } from '../data/time.ts';
import { moveTicket, standingOf, useFeedback } from '../data/work.ts';
import { toast } from '../nav.ts';
import { Symbol } from '../parts/icons.tsx';

/** Approves the latest revision and hands the ticket off, or sends it back for another one. */
function settle(t: Ticket, r: Round, status: 'approved' | 'changes', says: string) {
  patch('rounds', r.id, { status, said: { who: get().me, at: now() } });
  const undoMove = moveTicket(t, status === 'approved' ? 'done' : 'refine');
  toast(says, 'Undo', () => {
    patch('rounds', r.id, { status: r.status ?? '', said: r.said ?? null });
    undoMove();
  });
}

export function Outcome({ ticket: t, round: r, n, onShare }: { ticket: Ticket; round: Round; n: number; onShare: () => void }) {
  const mayReview = useLevel('reviews') === 2;
  const person = usePerson();
  const { state, words } = standingOf(r, true, useFeedback(r.id));
  const by = r.said ? person(r.said.who).first : '';
  const time = r.said && <span className="mut">{ago(r.said.at)}</span>;
  const approve = () => settle(t, r, 'approved', `Revision ${n} approved and handed off`);
  const share = (
    <button type="button" className="btn" onClick={onShare}>
      <Symbol name="plus" size={15} />
      Revision {n + 1}
    </button>
  );
  if (state === 'approved')
    return (
      <div className="gate is-approved">
        <Symbol name="check" size={17} weight={2.4} />
        <b>{by ? `${by} approved it` : 'Approved'}</b> {time}
        <span className="grow" />
        {mayReview && share}
      </div>
    );
  if (state === 'asked')
    return (
      <div className="gate is-asked">
        <Symbol name="refresh" size={17} weight={2} />
        <b>{by ? `${by} asked for changes` : 'Changes asked'}</b> {time}
        <span className="grow" />
        {mayReview && share}
      </div>
    );
  return (
    <div className="gate is-open">
      <b>{words}</b>
      <span className="grow" />
      {mayReview && (
        <>
          <button type="button" className="btn" onClick={() => settle(t, r, 'changes', 'Changes asked')}>
            Ask for changes
          </button>
          <button type="button" className="btn pri" onClick={approve}>
            Approve
          </button>
        </>
      )}
    </div>
  );
}
