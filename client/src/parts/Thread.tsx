// What people say about a ticket or a project, with the oldest first. Feedback on a design is in Revisions.tsx.
import { useRef, useState } from 'react';
import { HEALTH, type Comment, type Health } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { drop, put, useBasil, useLevel } from '../data/store.ts';
import { ago, longDay } from '../data/time.ts';
import { addComment, useComments } from '../data/work.ts';
import { toast } from '../nav.ts';
import { Avatar, cx, HealthMark, IconButton } from './basics.tsx';
import { GrowingText } from './text.tsx';

const Posts = ({ comments }: { comments: Comment[] }) => (
  <ol className="acts">
    {comments.map((c) => (
      <li key={c.id}>
        <Said comment={c} />
      </li>
    ))}
  </ol>
);

export function ProjectThread({ project }: { project: string }) {
  return (
    <section className="thread">
      <h2>Updates</h2>
      <Posts comments={useComments(project)} />
      <Say on={project} project />
    </section>
  );
}

export const TicketThread = ({ ticket }: { ticket: string }) => (
  <section className="thread">
    <h2>Comments</h2>
    <Posts comments={useComments(ticket)} />
    <Say on={ticket} />
  </section>
);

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

/** Where you write. In a project it can also say how things are going. */
function Say({ on, project }: { on: string; project?: boolean }) {
  const me = useBasil((s) => s.me);
  const mayChange = useLevel('tickets') === 2;
  const [text, setText] = useState('');
  const [health, setHealth] = useState<Health>();
  const box = useRef<HTMLDivElement>(null);
  const said = text.trim();
  const send = () => {
    if (!said) return;
    addComment(on, said, health);
    setText('');
    setHealth(undefined);
  };
  return (
    <div className="saybox" ref={box}>
      <Avatar who={me} size={28} />
      <div>
        <GrowingText
          aria-label="Write in the thread"
          placeholder={project ? 'Write an update' : 'Write a comment'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            send();
          }}
        />
        <div className="row">
          {project && mayChange && (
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
          <IconButton icon="up" size={17} label="Send" className={cx('send', said && 'ready')} disabled={!said} onClick={send} />
        </div>
      </div>
    </div>
  );
}
