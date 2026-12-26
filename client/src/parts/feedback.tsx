// Feedback on a round and what came of it. The ticket's thread and the full-size design both show it.
import type { Feedback, Round, Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { drop, get, patch, put } from '../data/store.ts';
import { now, when } from '../data/time.ts';
import { moveTicket, useRounds } from '../data/work.ts';
import { go, toast } from '../nav.ts';
import { Avatar, cx, IconButton } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { Editable } from './text.tsx';

/** What someone said first. Replies stand under it. */
export const rootsOf = (feedback: Feedback[]) => feedback.filter((f) => !f.re || !feedback.some((x) => x.id === f.re));

/** Approves the latest iteration and hands the ticket off, or sends it back for another one. */
function settle(t: Ticket, r: Round, status: 'approved' | 'changes', says: string) {
  const undo = () => {
    patch('rounds', r.id, { status: r.status ?? '', said: r.said ?? null });
    undoMove();
  };
  patch('rounds', r.id, { status, said: { who: get().me, at: now() } });
  const undoMove = moveTicket(t, status === 'approved' ? 'done' : 'refine');
  toast(says, 'Undo', undo);
}
export const requestIteration = (t: Ticket, r: Round) => settle(t, r, 'changes', 'Iteration requested');

/** `short` leaves out asking for another, where that is offered right next to it. */
export function Verdict({ ticket: t, round: r, n, short }: { ticket: Ticket; round: Round; n: number; short?: boolean }) {
  if (r.status === 'approved')
    return (
      <span className="okd">
        <Symbol name="check" size={16} weight={2.4} />
        Approved
      </span>
    );
  return (
    <>
      {r.status !== 'changes' && !short && (
        <button type="button" className="btn" onClick={() => requestIteration(t, r)}>
          Request iteration
        </button>
      )}
      <button type="button" className="btn pri" onClick={() => settle(t, r, 'approved', `Iteration ${n} approved and handed off`)}>
        Approve
      </button>
    </>
  );
}
/** One quiet line until there is a decision to keep. */
export function DecisionBox({ round: r }: { round: Round }) {
  const rounds = useRounds(r.t);
  const picked = rounds.findIndex((x) => x.id === r.pick);
  return (
    <section className="dec">
      <h3>Decision</h3>
      <Editable
        className="dn"
        label="Decision"
        placeholder="Write what you decided"
        value={r.dec}
        onSave={(dec) => patch('rounds', r.id, { dec })}
      />
      {(r.dec || r.why) && (
        <Editable
          multiline
          className="mut"
          label="Why"
          placeholder="And why?"
          value={r.why}
          onSave={(why) => patch('rounds', r.id, { why })}
        />
      )}
      {picked >= 0 && (
        <button type="button" className="ghost" onClick={() => go(`${r.t}~${picked + 1}`)}>
          Went with iteration {picked + 1}
        </button>
      )}
    </section>
  );
}

export function FeedbackItem({
  feedback: f,
  n,
  replies,
  chosen,
  onChoose,
}: {
  feedback: Feedback;
  n: number;
  replies: Feedback[];
  chosen?: boolean;
  onChoose?: () => void;
}) {
  const person = usePerson();
  const save = (change: Partial<Feedback>) => patch('feedback', f.id, change);
  const remove = () => {
    drop('feedback', f.id);
    toast('Feedback deleted', 'Undo', () => put('feedback', f));
  };
  return (
    <article data-id={f.id} className={cx('fb', chosen && 'on')} onClick={onChoose}>
      <header>
        {f.x != null ? <span className="pin still">{n}</span> : <Avatar who={f.who} />}
        <b>{person(f.who).name}</b>
        <span className="mut">
          {f.src !== 'review' && `${f.src}, `}
          {when(f.at)}
        </span>
        <span className="grow" />
        <IconButton icon="x" size={14} className="act" label="Delete this feedback" onClick={remove} />
      </header>
      <p>{f.text}</p>
      {replies.map((r) => (
        <p className="re" key={r.id}>
          <b>{person(r.who).first}</b> {r.text}
        </p>
      ))}
      {f.ok == null ? (
        <div className="row tight">
          <button type="button" className="btn sml" onClick={() => save({ ok: true })}>
            Changed it
          </button>
          <button type="button" className="btn sml" onClick={() => save({ ok: false })}>
            Kept it
          </button>
        </div>
      ) : (
        <div className="out">
          <button type="button" className={cx(f.ok && 'yes')} title="Decide again" onClick={() => save({ ok: null })}>
            {f.ok ? 'Changed' : 'Kept'}
          </button>
          <Editable
            multiline
            className="mut"
            label="What was done about it"
            placeholder={f.ok ? 'What changed because of it?' : 'Why did it stay?'}
            value={f.did}
            onSave={(did) => save({ did })}
          />
        </div>
      )}
    </article>
  );
}
