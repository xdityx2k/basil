// What people say about a ticket or a project, and what happened to it, in one thread with the oldest first.
import { useRef, useState, type ReactNode } from 'react';
import { HEALTH, stageOf, type Comment, type Health, type Round, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { warm } from '../data/pictures.ts';
import { drop, patch, put, useBasil, useLevel } from '../data/store.ts';
import { ago, longDay } from '../data/time.ts';
import { addComment, addFeedback, roundWord, useComments, useFeedback, useRounds } from '../data/work.ts';
import { go, press, toast } from '../nav.ts';
import { Avatar, Cycles, cx, HealthMark, IconButton, Picture, Ring, Segments, Switch } from './basics.tsx';
import { DecisionBox, FeedbackItem, rootsOf, Verdict } from './feedback.tsx';
import { Symbol } from './icons.tsx';
import { Editable, GrowingText } from './text.tsx';

interface Event {
  key: string;
  at: string;
  what: ReactNode;
}
const Events = ({ events }: { events: Event[] }) => (
  <ol className="acts">
    {events
      .toSorted((a, b) => (a.at < b.at ? -1 : 1))
      .map((e) => (
        <li key={e.key}>{e.what}</li>
      ))}
  </ol>
);
const useSaid = (on: string): Event[] => useComments(on).map((c) => ({ key: c.id, at: c.at, what: <Said comment={c} /> }));

export function Activity({ on }: { on: string }) {
  return (
    <section>
      <h2>Thread</h2>
      <Events events={useSaid(on)} />
      <Say on={on} />
    </section>
  );
}

/** This much can always be shown. */
const FEW = 3;
type Show = 'all' | 'decisions';
const SHOW: { id: Show; name: string }[] = [
  { id: 'all', name: 'Everything' },
  { id: 'decisions', name: 'Decisions' },
];
/** The whole story of a ticket. A review is part of it: each round is a post with its feedback and its decision inside. */
export function TicketThread({ ticket: t, onShare }: { ticket: Ticket; onShare: () => void }) {
  const [show, setShow] = useState<Show>('all');
  const [unfolded, setUnfolded] = useState(false);
  const person = usePerson();
  const said = useSaid(t.id);
  const rounds = useRounds(t.id);
  const post = (r: Round, i: number) => (
    <RoundPost key={`${r.id} ${show}`} ticket={t} round={r} n={i + 1} latest={i === rounds.length - 1} brief={show === 'decisions'} />
  );
  const posts = rounds.map((r, i) => ({ key: r.id, at: r.at, round: r, what: post(r, i) }));
  const happened: Event[] = [
    {
      key: 'made',
      at: t.at,
      what: (
        <Happened mark={<Symbol name="ticket" size={15} />} at={t.at}>
          {t.by ? (
            <>
              <b>{person(t.by).first}</b> made this ticket
            </>
          ) : (
            'Ticket made'
          )}
        </Happened>
      ),
    },
    // A new round already says that the ticket went into review.
    ...(t.log ?? [])
      .filter((l) => l.s !== 'feedback')
      .map((l, i) => ({
        key: `log-${i}`,
        at: l.at,
        what: (
          <Happened mark={<Ring stage={l.s} />} at={l.at}>
            Moved to <b>{stageOf(l.s).name}</b>
          </Happened>
        ),
      })),
  ];
  const everything = [...happened, ...posts, ...said];
  // A long story starts at the round before the latest one.
  const from = rounds.at(-2)?.at ?? '';
  const earlier = everything.filter((e) => e.at < from).length;
  const folded = earlier > FEW && !unfolded;
  const decided = posts.filter((p) => p.round.dec);
  const last = rounds.at(-1);
  return (
    <section className="thread">
      <header className="row">
        <h2>Thread</h2>
        <Cycles rounds={rounds} word />
        <span className="grow" />
        {decided.length > 0 && <Segments label="Show" value={show} options={SHOW} onChange={setShow} />}
      </header>
      {show === 'all' && folded && (
        <button type="button" className="ghost" onClick={() => setUnfolded(true)}>
          Show {earlier} earlier
        </button>
      )}
      <Events events={show === 'decisions' ? decided : folded ? everything.filter((e) => e.at >= from) : everything} />
      <Say on={t.id} round={last && last.status !== 'approved' ? { ...last, n: rounds.length } : undefined} onShare={onShare} />
    </section>
  );
}

const Happened = ({ mark, at, children }: { mark: ReactNode; at: string; children: ReactNode }) => (
  <div className="hap">
    <span className="mk">{mark}</span>
    <span>{children}</span>
    <time className="mut" title={longDay(at)}>
      {ago(at)}
    </time>
  </div>
);

interface RoundPostProps {
  ticket: Ticket;
  round: Round;
  n: number;
  latest: boolean;
  /** Only what was decided, and why. */
  brief: boolean;
}
/** The newest round is open. Earlier ones are one line each, until you want to know more. */
function RoundPost({ ticket: t, round: r, n, latest, brief }: RoundPostProps) {
  const [open, setOpen] = useState(latest && !brief);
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
              <span className="mut nw">shared round {n}</span>
              <time className="mut nw" title={longDay(r.at)}>
                {ago(r.at)}
              </time>
            </span>
            {!open && <span className={cx(!brief && 'one', r.dec && 'dec-l')}>{r.dec || r.title}</span>}
            {brief && !open && r.why && <span className="mut">{r.why}</span>}
          </span>
          <span className="word">{roundWord(r, latest, feedback)}</span>
          <Symbol name="next" size={14} />
        </button>
        {open && <RoundInside ticket={t} round={r} n={n} latest={latest} wide={wide} />}
      </div>
    </article>
  );
}
function RoundInside({ ticket: t, round: r, n, latest, wide }: Omit<RoundPostProps, 'brief'> & { wide: boolean }) {
  const feedback = useFeedback(r.id);
  const mayChange = useLevel('reviews') === 2;
  return (
    <div className={cx('post-in', !wide && 'beside')}>
      <button type="button" className="post-pic" aria-label={`Open round ${n} full size`} {...press(() => go(`${t.id}~${n}`))}>
        <Picture round={r} phone={!wide} />
        <span>
          <Symbol name="eye" size={15} />
          Open
        </span>
      </button>
      <fieldset disabled={!mayChange}>
        <Editable className="p-title" label="Round title" value={r.title} onSave={(title) => patch('rounds', r.id, { title })} />
        <Editable
          multiline
          className="mut"
          label="What this round shows"
          placeholder="What does this round show?"
          value={r.what}
          onSave={(what) => patch('rounds', r.id, { what })}
        />
        {rootsOf(feedback).map((f, i) => (
          <FeedbackItem key={f.id} feedback={f} n={i + 1} replies={feedback.filter((x) => x.re === f.id)} />
        ))}
        <DecisionBox round={r} />
        {latest && mayChange && (
          <div className="row tight verdict">
            <Verdict ticket={t} round={r} n={n} />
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
  /** The round that is being reviewed. What you write goes on it, unless you say otherwise. */
  round?: Round & { n: number };
  onShare?: () => void;
}
/** The one place to write: feedback on the round in review, a comment, or an update on how the work is going. */
function Say({ on, round, onShare }: SayProps) {
  const me = useBasil((s) => s.me);
  const maySetHealth = useLevel('tickets') === 2;
  const mayReview = useLevel('reviews') === 2;
  const [text, setText] = useState('');
  const [health, setHealth] = useState<Health>();
  const [asComment, setAsComment] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const ready = !!text.trim();
  const reviewing = mayReview && round && !asComment;
  const send = () => {
    if (!ready) return;
    if (reviewing) addFeedback(round, text.trim());
    else addComment(on, text.trim(), health);
    setText('');
    setHealth(undefined);
  };
  /** So Enter still sends. */
  const focus = () => box.current!.querySelector('textarea')!.focus();
  return (
    <div className="saybox" ref={box}>
      <Avatar who={me} size={28} />
      <div>
        <GrowingText
          aria-label="Write in the thread"
          placeholder={reviewing ? `Give feedback on round ${round.n}` : 'Write a comment or an update'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return;
            e.preventDefault();
            send();
          }}
        />
        <div className="row">
          {onShare && mayReview && (
            <IconButton icon="picture" size={18} label={round ? 'Share the next round' : 'Share a design'} onClick={onShare} />
          )}
          {round && mayReview && (
            <label className="row tight as">
              <Switch
                on={!asComment}
                label={`Feedback on round ${round.n}`}
                onClick={() => {
                  setAsComment(!asComment);
                  focus();
                }}
              />
              Feedback on round {round.n}
            </label>
          )}
          {maySetHealth && !reviewing && (
            <span className="healths" role="group" aria-label="How it’s going">
              {HEALTH.map((h) => (
                <button
                  type="button"
                  key={h.id}
                  className={cx(h.id === health && 'on')}
                  aria-pressed={h.id === health}
                  onClick={() => {
                    setHealth(h.id === health ? undefined : h.id);
                    focus();
                  }}
                >
                  <HealthMark health={h.id} />
                </button>
              ))}
            </span>
          )}
          <span className="grow" />
          <button type="button" className={cx('ib send', ready && 'ready')} aria-label="Send" disabled={!ready} onClick={send}>
            <Symbol name="send" size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
