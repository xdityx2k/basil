// One thing someone said: who and when, the words, reactions, and the answers under it.
import { useState } from 'react';
import type { Feedback } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { decide, unsay, type Post } from '../data/talk.ts';
import { longDay, when } from '../data/time.ts';
import { toast } from '../nav.ts';
import { Avatar, cx, HealthMark, IconButton, plural } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Editable, GrowingText } from '../parts/text.tsx';
import { fold, useFolded } from './folds.ts';
import { QuickReactions, Reactions } from './Reactions.tsx';

interface Props {
  post: Post;
  /** Answers someone else, so it stands smaller and inside. */
  answer?: boolean;
  /** The number of its pin on the design. */
  pin?: number;
  /** Its pin on the design is the one picked. */
  on?: boolean;
  onPick?: () => void;
  onAnswer: (text: string) => void;
}

/** With more answers than this, the oldest wait behind one line. */
const SHOWN = 4;

export function Message({ post: p, answer, pin, on, onPick, onAnswer }: Props) {
  const { first, name } = usePerson()(p.who);
  const [answering, setAnswering] = useState(false);
  const [all, setAll] = useState(false);
  const folded = useFolded(p.id);
  const hidden = all ? 0 : Math.max(0, p.replies.length - SHOWN);
  const start = () => setAnswering(true);
  if (folded && !on) return <Folded post={p} pin={pin} />;
  return (
    <article className={cx('msg', on && 'on')} data-id={p.id} onClick={onPick}>
      <Avatar who={p.who} size={answer ? 22 : 30} />
      <div className="msg-in">
        <header>
          <b title={name}>{first}</b>
          <time className="mut" title={longDay(p.at)}>
            {when(p.at)}
            {p.src && `, ${p.src}`}
          </time>
          {p.comment?.health && <HealthMark health={p.comment.health} />}
          {!!pin && <span className="pin still">{pin}</span>}
        </header>
        <p>{p.text}</p>
        {p.feedback && !answer && <Outcome feedback={p.feedback} />}
        <Reactions on={p.id} />
        {(p.replies.length > 0 || answering) && (
          <div className="answers">
            <button
              type="button"
              className="spine"
              title="Fold this thread"
              aria-label="Fold this thread"
              onClick={(e) => (e.stopPropagation(), fold([p.id], true))}
            />
            {hidden > 0 && (
              <button type="button" className="ghost" onClick={() => setAll(true)}>
                Show {plural(hidden, 'earlier reply', 'earlier replies')}
              </button>
            )}
            {p.replies.slice(hidden).map((r) => (
              <Message key={r.id} post={r} answer onAnswer={onAnswer} />
            ))}
            {answering ? (
              <Answer to={first} onSend={onAnswer} onClose={() => setAnswering(false)} />
            ) : (
              <button type="button" className="ghost" onClick={start}>
                Reply
              </button>
            )}
          </div>
        )}
      </div>
      <Over post={p} onReply={answer ? undefined : start} />
    </article>
  );
}

/** A thread as one line: who started it, how it began, and how it ended. */
function Folded({ post: p, pin }: { post: Post; pin?: number }) {
  const { first } = usePerson()(p.who);
  const f = p.feedback;
  return (
    <button type="button" className="msg folded" data-id={p.id} title="Open this thread" onClick={() => fold([p.id], false)}>
      <Avatar who={p.who} size={22} />
      <b>{first}</b>
      <span className="mut one">{p.text}</span>
      {!!pin && <span className="pin still">{pin}</span>}
      {f && (
        <i
          className={cx('end', f.ok == null ? 'wants' : f.ok && 'yes')}
          title={f.ok == null ? 'Needs a change' : f.ok ? 'Changed' : 'Kept'}
        />
      )}
      {p.replies.length > 0 && <span className="mut more">{plural(p.replies.length, 'reply', 'replies')}</span>}
    </button>
  );
}

/** What you can do with it. Shown while you point at it. */
function Over({ post, onReply }: { post: Post; onReply?: () => void }) {
  const mayRemove = useBasil((s) => s.me === post.who || s.admin);
  const remove = () => toast(post.feedback ? 'Feedback deleted' : 'Comment deleted', 'Undo', unsay(post));
  return (
    <div className="acts" onClick={(e) => e.stopPropagation()}>
      <QuickReactions on={post.id} />
      {onReply && <IconButton icon="reply" size={17} label="Reply" onClick={onReply} />}
      {onReply && <IconButton icon="fold" size={17} label="Fold this thread" onClick={() => fold([post.id], true)} />}
      {mayRemove && <IconButton icon="trash" size={16} label="Delete" onClick={remove} />}
    </div>
  );
}

function Answer({ to, onSend, onClose }: { to: string; onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  return (
    <div className="answer">
      <GrowingText
        autoFocus
        aria-label={`Reply to ${to}`}
        placeholder={`Reply to ${to}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => !text.trim() && onClose()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (!text.trim()) return;
          onSend(text.trim());
          setText('');
        }}
      />
    </div>
  );
}

/** What was done about feedback on a design. */
function Outcome({ feedback: f }: { feedback: Feedback }) {
  const mayDecide = useLevel('reviews') === 2;
  if (f.ok == null)
    return (
      <div className="outcome">
        <span className="wants">Needs a change</span>
        {mayDecide && (
          <>
            <button type="button" className="btn sml" onClick={() => decide(f, { ok: true })}>
              <Symbol name="check" size={14} weight={2.2} />
              Changed it
            </button>
            <button type="button" className="btn sml" onClick={() => decide(f, { ok: false })}>
              Keep it
            </button>
          </>
        )}
      </div>
    );
  return (
    <div className="outcome">
      <button
        type="button"
        className={cx('settled', f.ok && 'yes')}
        title="Decide again"
        disabled={!mayDecide}
        onClick={() => decide(f, { ok: null })}
      >
        <Symbol name={f.ok ? 'check' : 'minus'} size={13} weight={2.4} />
        {f.ok ? 'Changed' : 'Kept'}
      </button>
      {(f.did || mayDecide) && (
        <Editable
          multiline
          className="mut"
          label="What was done about it"
          placeholder={f.ok ? 'What changed?' : 'Why did it stay?'}
          value={f.did}
          onSave={(did) => decide(f, { did })}
        />
      )}
    </div>
  );
}
