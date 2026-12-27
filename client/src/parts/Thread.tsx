// What people say about a ticket or a project, with the oldest first. In a ticket, every iteration is a post in it.
import { useRef, useState, type ReactNode } from 'react';
import { HEALTH, type Comment, type Health, type Round, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { warm } from '../data/pictures.ts';
import { drop, patch, put, useBasil, useLevel } from '../data/store.ts';
import { ago, longDay } from '../data/time.ts';
import { addComment, addFeedback, roundWord, useComments, useFeedback, useRounds } from '../data/work.ts';
import { go, press, toast } from '../nav.ts';
import { Avatar, cx, HealthMark, IconButton, Picture } from './basics.tsx';
import { DecisionBox, FeedbackItem, requestIteration, rootsOf, Verdict } from './feedback.tsx';
import { Symbol } from './icons.tsx';
import { Editable, GrowingText } from './text.tsx';

interface Post {
  key: string;
  at: string;
  what: ReactNode;
}
const Posts = ({ posts }: { posts: Post[] }) => (
  <ol className="acts">
    {posts
      .toSorted((a, b) => (a.at < b.at ? -1 : 1))
      .map((p) => (
        <li key={p.key}>{p.what}</li>
      ))}
  </ol>
);
const useSaid = (on: string): Post[] => useComments(on).map((c) => ({ key: c.id, at: c.at, what: <Said comment={c} /> }));

export function ProjectThread({ project }: { project: string }) {
  return (
    <section className="thread">
      <h2>Updates</h2>
      <Posts posts={useSaid(project)} />
      <Say on={project} />
    </section>
  );
}

/** This much can always be shown. */
const FEW = 3;
export function TicketThread({ ticket: t, onShare }: { ticket: Ticket; onShare: () => void }) {
  const [unfolded, setUnfolded] = useState(false);
  const said = useSaid(t.id);
  const rounds = useRounds(t.id);
  const last = rounds.at(-1);
  const all: Post[] = [
    ...said,
    ...rounds.map((r, i) => ({ key: r.id, at: r.at, what: <RoundPost ticket={t} round={r} n={i + 1} latest={r === last} /> })),
  ];
  // A long story starts at the iteration before the latest one.
  const from = rounds.at(-2)?.at ?? '';
  const earlier = all.filter((p) => p.at < from).length;
  const folded = earlier > FEW && !unfolded;
  const inReview = last && last.status !== 'approved' && last.status !== 'changes';
  return (
    <section className="thread">
      {folded && (
        <button type="button" className="ghost" onClick={() => setUnfolded(true)}>
          Show {earlier} earlier
        </button>
      )}
      <Posts posts={folded ? all.filter((p) => p.at >= from) : all} />
      <Say on={t.id} review={inReview ? { ticket: t, round: last } : undefined} onShare={onShare} />
    </section>
  );
}

interface RoundPostProps {
  ticket: Ticket;
  round: Round;
  n: number;
  latest: boolean;
}
/** The newest round is open. Earlier ones are one line each, until you want to know more. */
function RoundPost({ ticket: t, round: r, n, latest }: RoundPostProps) {
  const [open, setOpen] = useState(latest);
  const person = usePerson();
  const feedback = useFeedback(r.id);
  const wide = !t.phone || !!r.wide;
  return (
    <article className={cx('post', open && 'open')}>
      <Avatar who={r.by || t.who} size={28} />
      <div>
        <button type="button" className="post-top" aria-expanded={open} onPointerEnter={() => warm(r)} onClick={() => setOpen(!open)}>
          {!open && <Picture round={r} phone={!wide} className="mini" />}
          <span className="grow">
            <span className="row tight">
              <b>{person(r.by || t.who).first}</b>
              <span className="mut nw">shared iteration {n}</span>
              <time className="mut nw" title={longDay(r.at)}>
                {ago(r.at)}
              </time>
            </span>
            {!open && <span className={cx('one', r.dec && 'dec-l')}>{r.dec || r.title}</span>}
          </span>
          <span className="word">{roundWord(r, latest, feedback)}</span>
          <Symbol name="next" size={14} />
        </button>
        {open && <RoundInside ticket={t} round={r} n={n} latest={latest} wide={wide} />}
      </div>
    </article>
  );
}
function RoundInside({ ticket: t, round: r, n, latest, wide }: RoundPostProps & { wide: boolean }) {
  const feedback = useFeedback(r.id);
  const mayChange = useLevel('reviews') === 2;
  return (
    <div className={cx('post-in', !wide && 'beside')}>
      <button type="button" className="post-pic" aria-label={`Open iteration ${n} full size`} {...press(() => go(`${t.id}~${n}`))}>
        <Picture round={r} phone={!wide} />
        <span>
          <Symbol name="eye" size={15} />
          Open
        </span>
      </button>
      <fieldset disabled={!mayChange}>
        <Editable className="p-title" label="Iteration title" value={r.title} onSave={(title) => patch('rounds', r.id, { title })} />
        <Editable
          multiline
          className="mut"
          label="What this iteration shows"
          placeholder="What does this iteration show?"
          value={r.what}
          onSave={(what) => patch('rounds', r.id, { what })}
        />
        {rootsOf(feedback).map((f, i) => (
          <FeedbackItem key={f.id} feedback={f} n={i + 1} replies={feedback.filter((x) => x.re === f.id)} />
        ))}
        <DecisionBox round={r} />
        {latest && mayChange && (
          <div className="row tight verdict">
            <Verdict short ticket={t} round={r} n={n} />
          </div>
        )}
      </fieldset>
    </div>
  );
}

function Said({ comment: c }: { comment: Comment }) {
  const person = usePerson();
  const mine = useBasil((s) => s.me === c.who);
  const remove = () => {
    drop('comments', c.id);
    toast('Comment deleted', 'Undo', () => put('comments', c));
  };
  return (
    <article className="said">
      <Avatar who={c.who} size={28} />
      <div>
        <header>
          <b>{person(c.who).first}</b>
          <time className="mut" title={longDay(c.at)}>
            {ago(c.at)}
          </time>
          {c.health && <HealthMark health={c.health} />}
          <span className="grow" />
          {mine && <IconButton icon="x" size={14} label="Delete comment" className="act" onClick={remove} />}
        </header>
        <p>{c.text}</p>
      </div>
    </article>
  );
}

interface SayProps {
  on: string;
  /** The iteration that is being reviewed. */
  review?: { ticket: Ticket; round: Round };
  onShare?: () => void;
}
/** The one place to write. While a design is in review, what you write is feedback on it. In a project it can say how things are going. */
function Say({ on, review, onShare }: SayProps) {
  const me = useBasil((s) => s.me);
  const mayChange = useLevel('tickets') === 2;
  const mayReview = useLevel('reviews') === 2;
  const [text, setText] = useState('');
  const [health, setHealth] = useState<Health>();
  const box = useRef<HTMLDivElement>(null);
  const said = text.trim();
  const reviewing = mayReview && review;
  const send = () => {
    if (!said) return;
    if (reviewing) addFeedback(review.round, said);
    else addComment(on, said, health);
    setText('');
    setHealth(undefined);
  };
  const askForMore = () => {
    send();
    requestIteration(review!.ticket, review!.round);
  };
  return (
    <div className="saybox" ref={box}>
      <Avatar who={me} size={28} />
      <div>
        <GrowingText
          aria-label="Write in the thread"
          placeholder={reviewing ? 'Share feedback on this design' : onShare ? 'Reply' : 'Write an update'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            send();
          }}
        />
        <div className="row">
          {onShare && mayReview && <IconButton icon="picture" size={18} label="Share a design" onClick={onShare} />}
          {!onShare && mayChange && (
            <span className="healths" role="group" aria-label="How it’s going">
              {HEALTH.map((h) => (
                <button
                  type="button"
                  key={h.id}
                  className={cx(h.id === health && 'on')}
                  aria-pressed={h.id === health}
                  onClick={() => {
                    setHealth(h.id === health ? undefined : h.id);
                    // So Enter still sends.
                    box.current!.querySelector('textarea')!.focus();
                  }}
                >
                  <HealthMark health={h.id} />
                </button>
              ))}
            </span>
          )}
          <span className="grow" />
          {reviewing && (
            <button type="button" className="btn sml" onClick={askForMore}>
              Request iteration
            </button>
          )}
          <IconButton icon="up" size={17} label="Send" className={cx('send', said && 'ready')} disabled={!said} onClick={send} />
        </div>
      </div>
    </div>
  );
}
