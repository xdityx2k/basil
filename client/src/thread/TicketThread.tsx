// A ticket's one conversation, from the first word to the approval. Every revision is a chapter in it, and one is open at a time.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Round, Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { patch, useBasil, useLevel } from '../data/store.ts';
import { addComment, chaptersOf, saidIn, type Chapter, type Post } from '../data/talk.ts';
import { ago } from '../data/time.ts';
import { addFeedback, feedbackOf, standingOf, useComments, useRounds } from '../data/work.ts';
import { cx, IconButton, Picture } from '../parts/basics.tsx';
import { Divider } from '../parts/Divider.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Editable } from '../parts/text.tsx';
import { Composer } from './Composer.tsx';
import { fold, useAllFolded, useFolded } from './folds.ts';
import { Message } from './Message.tsx';
import { Outcome } from './Outcome.tsx';

export function useChapters(ticket: string): Chapter[] {
  const rounds = useRounds(ticket);
  const comments = useComments(ticket);
  const feedback = useBasil((s) => s.feedback);
  return useMemo(
    () =>
      chaptersOf(
        rounds,
        feedback.filter((f) => f.t === ticket),
        comments,
      ),
    [rounds, comments, feedback, ticket],
  );
}
/** Feedback that points at a spot on the design. Its place in this list is the number on its pin. */
export const pinsOf = (posts: Post[] = []) => posts.filter((p) => p.feedback?.x != null);

/** The whole panel, among what can be folded away. */
const PANEL = 'conversation';

interface Props {
  ticket: Ticket;
  /** The revision on show. */
  open?: Round;
  onOpen: (r: Round) => void;
  /** The feedback whose pin is picked. */
  picked: string;
  onPick: (id: string) => void;
  onShare: () => void;
}
export function TicketThread({ ticket: t, open, onOpen, picked, onPick, onShare }: Props) {
  const chapters = useChapters(t.id);
  const rounds = useRounds(t.id);
  const latest = open === rounds.at(-1);
  const scroll = useRef<HTMLDivElement>(null);
  const posts = chapters.flatMap((c) => c.posts);
  const said = saidIn(posts);
  const away = useFolded(PANEL);
  // Like any conversation, it opens at its end, which the styles see to. An earlier revision has to be brought into view.
  useLayoutEffect(() => {
    if (!latest) scroll.current?.querySelector('.chapter.open')?.scrollIntoView({ block: 'start' });
  }, [open?.id, latest]);
  // What you say yourself is always in view.
  const seen = useRef(said);
  useLayoutEffect(() => {
    if (said > seen.current && latest) scroll.current?.scrollTo({ top: 0 });
    seen.current = said;
  }, [said, latest]);
  useLayoutEffect(() => {
    if (picked)
      scroll.current?.querySelector(`[data-id="${CSS.escape(picked)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [picked]);
  if (away)
    return (
      <button type="button" className="talk away" title="Open the conversation" onClick={() => fold([PANEL], false)}>
        <Symbol name="chat" size={19} />
        <b>Conversation</b>
        {said > 0 && <span className="mut">{said}</span>}
      </button>
    );
  return (
    <aside className="talk" aria-label="Conversation">
      <Divider of="talk" at="start" label="the conversation" />
      <header>
        <b>Conversation</b>
        {said > 0 && <span className="mut">{said}</span>}
        <span className="grow" />
        <FoldAll ids={posts.map((p) => p.id)} />
        <IconButton icon="sidebar" size={18} label="Hide the conversation" onClick={() => fold([PANEL], true)} />
      </header>
      <div className="talk-in" ref={scroll}>
        <div>
          {chapters.map((c) =>
            c.round ? (
              <Revision
                key={c.round.id}
                ticket={t}
                chapter={c}
                n={rounds.indexOf(c.round) + 1}
                of={rounds.length}
                isOpen={c.round === open}
                onOpen={() => onOpen(c.round!)}
                picked={picked}
                onPick={onPick}
              />
            ) : (
              <section key="before" className="chapter">
                <Talk ticket={t} chapter={c} picked={picked} onPick={onPick} />
              </section>
            ),
          )}
          {!chapters.length && <p className="empty">Nobody has said anything yet.</p>}
        </div>
      </div>
      {open && latest && <Outcome ticket={t} round={open} n={rounds.length} onShare={onShare} />}
      <Say ticket={t} round={open} n={open ? rounds.indexOf(open) + 1 : 0} />
    </aside>
  );
}

/** Every thread at once: down to one line each, or open again. */
export function FoldAll({ ids }: { ids: string[] }) {
  const all = useAllFolded(ids);
  if (ids.length < 2) return null;
  return (
    <IconButton
      icon={all ? 'unfold' : 'fold'}
      size={18}
      label={all ? 'Open every thread' : 'Fold every thread'}
      onClick={() => fold(ids, !all)}
    />
  );
}

interface RevisionProps extends Pick<Props, 'ticket' | 'picked' | 'onPick'> {
  chapter: Chapter;
  n: number;
  of: number;
  /** The one on show. Only its words are open, until you fold them away too. */
  isOpen: boolean;
  onOpen: () => void;
}
function Revision({ isOpen, onOpen, picked, onPick, ...rest }: RevisionProps) {
  const id = rest.chapter.round!.id;
  const folded = useFolded(id);
  const open = isOpen && !folded;
  const toggle = () => {
    fold([id], open);
    if (!open) onOpen();
  };
  return (
    <section className={cx('chapter', open && 'open')}>
      <ChapterHead {...rest} open={open} onClick={toggle} />
      {open && <Talk ticket={rest.ticket} chapter={rest.chapter} picked={picked} onPick={onPick} />}
    </section>
  );
}

interface HeadProps extends Pick<RevisionProps, 'ticket' | 'chapter' | 'n' | 'of'> {
  open: boolean;
  onClick: () => void;
}
function ChapterHead({ ticket: t, chapter: c, n, of, open, onClick }: HeadProps) {
  const r = c.round!;
  const { state, words } = standingOf(r, n === of, feedbackOf(r.id));
  const count = saidIn(c.posts);
  return (
    <button type="button" className={`chapter-head is-${state}`} aria-expanded={open} onClick={onClick}>
      <Picture round={r} phone={t.phone && !r.wide} />
      <span className="grow">
        <b className="one">
          R{n} <span>{r.title}</span>
        </b>
        <span className="mut one">
          <i />
          {words}, {ago(r.at)}
        </span>
      </span>
      {count > 0 && (
        <span className="mut count">
          <Symbol name="chat" size={14} />
          {count}
        </span>
      )}
    </button>
  );
}

/** What a revision shows, everything said about it, and what was decided. */
export function Talk({ ticket: t, chapter, picked, onPick }: Pick<Props, 'ticket' | 'picked' | 'onPick'> & { chapter: Chapter }) {
  const { round: r, posts } = chapter;
  const mayReview = useLevel('reviews') === 2;
  const pins = pinsOf(posts);
  return (
    <div className="chapter-in">
      {r && (r.what || mayReview) && (
        <Editable
          multiline
          className="mut"
          label="What this revision shows"
          placeholder="What does this revision show?"
          value={r.what}
          onSave={(what) => patch('rounds', r.id, { what })}
        />
      )}
      {posts.map((p) => (
        <Message
          key={p.id}
          post={p}
          pin={pins.indexOf(p) + 1}
          on={picked === p.id}
          onPick={pins.includes(p) ? () => onPick(p.id) : undefined}
          onAnswer={(text) => addComment(t.id, text, { re: p.id })}
        />
      ))}
      {r && (r.dec || (mayReview && posts.length > 0)) && <Decision round={r} />}
    </div>
  );
}

function Decision({ round: r }: { round: Round }) {
  const mayReview = useLevel('reviews') === 2;
  const picked = useRounds(r.t).findIndex((x) => x.id === r.pick);
  return (
    <fieldset className={cx('decision', r.dec && 'made')} disabled={!mayReview}>
      <Symbol name="bulb" size={17} />
      <div>
        <Editable label="Decision" placeholder="Add the decision" value={r.dec} onSave={(dec) => patch('rounds', r.id, { dec })} />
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
        {picked >= 0 && <span className="mut">Went with R{picked + 1}</span>}
      </div>
    </fieldset>
  );
}

/** Where you write. On a design, it can also ask for a change, which then has to be decided. */
export function Say({ ticket: t, round: r, n }: { ticket: Ticket; round?: Round; n: number }) {
  const mayReview = useLevel('reviews') === 2;
  const [asks, setAsks] = useState(false);
  const { first } = usePerson()(t.who);
  const send = (text: string) => {
    if (r && asks) addFeedback(r, text);
    else addComment(t.id, text, r && { r: r.id });
    setAsks(false);
  };
  const to = r ? `on revision ${n}` : t.who ? `for ${first}` : 'on this ticket';
  return (
    <Composer placeholder={asks ? `What should change in revision ${n}?` : `Comment ${to}`} onSend={send}>
      {r && mayReview && (
        <button type="button" className={cx('ask', asks && 'on')} aria-pressed={asks} onClick={() => setAsks(!asks)}>
          <Symbol name="refresh" size={14} weight={2} />
          Needs a change
        </button>
      )}
    </Composer>
  );
}
