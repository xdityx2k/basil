// A ticket in the inbox: only what is new in it, and a place to answer. The whole of it is in the Tickets app.
import { useState } from 'react';
import type { Ticket } from '../../../../shared/model.ts';
import { get, useLevel } from '../../data/store.ts';
import { addComment, saidIn, type Post } from '../../data/talk.ts';
import { lookedAt } from '../../data/todo.ts';
import { isWaiting, pickUp, useRounds } from '../../data/work.ts';
import { go, press, toast } from '../../nav.ts';
import { Bar, plural } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { LinkCard } from '../../parts/LinkCard.tsx';
import { Message } from '../../thread/Message.tsx';
import { Say, useChapters } from '../../thread/TicketThread.tsx';

/** With nothing new, the last of it reminds you what it was about. */
const LAST = 2;

export function News({ ticket: t }: { ticket: Ticket }) {
  // What was new when you opened it stays new while you read.
  const [since] = useState(() => {
    const { marks, comments, feedback, me } = get();
    const said = [...comments, ...feedback].filter((x) => x.t === t.id);
    return lookedAt(t, said, me, marks.find((m) => m.id === t.id)?.seen);
  });
  const rounds = useRounds(t.id);
  const posts = useChapters(t.id).flatMap((c) => c.posts);
  const mayPick = useLevel('tickets') === 2;
  const isNew = (p: Post): boolean => p.at > since || p.replies.some(isNew);
  const news = posts.filter(isNew);
  const shown = news.length ? news : posts.slice(-LAST);
  const before = saidIn(posts) - saidIn(shown);
  const toTicket = press(() => go(t.id));
  return (
    <>
      <Bar title={<span className="mut">{t.no}</span>} onBack={() => go('inbox')}>
        {mayPick && isWaiting(t) && (
          <button type="button" className="btn pri" onClick={() => toast(`You picked up ${t.title}`, 'Undo', pickUp(t))}>
            Pick up
          </button>
        )}
        <button type="button" className="btn" {...toTicket}>
          Open ticket
          <Symbol name="right" size={14} />
        </button>
      </Bar>
      <div className="body">
        <div className="read news">
          <LinkCard link={rounds.length ? `${t.id}~${rounds.length}` : t.id} />
          {!posts.length && t.brief && <p className="lead">{t.brief}</p>}
          {shown.length > 0 && (
            <section>
              <header>
                <h3>{news.length ? 'New' : 'Said last'}</h3>
                {before > 0 && (
                  <button type="button" className="ghost" {...toTicket}>
                    {plural(before, 'earlier message')}
                  </button>
                )}
              </header>
              {shown.map((p) => (
                <Message key={p.id} post={p} onAnswer={(text) => addComment(t.id, text, { re: p.id })} />
              ))}
            </section>
          )}
        </div>
      </div>
      <div className="news-say">
        <Say ticket={t} round={rounds.at(-1)} n={rounds.length} />
      </div>
    </>
  );
}
