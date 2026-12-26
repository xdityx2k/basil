// What people say about a ticket or a project, together with what happened to it, oldest first.
import { useRef, useState, type ReactNode } from 'react';
import { HEALTH, stageOf, type Comment, type Health, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { drop, put, useBasil, useLevel } from '../data/store.ts';
import { ago, longDay } from '../data/time.ts';
import { addComment, roundWord, useComments, useFeedback, useRounds } from '../data/work.ts';
import { go, press, toast } from '../nav.ts';
import { Avatar, cx, HealthMark, IconButton, Ring } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { GrowingText } from './text.tsx';
import type { Round } from '../../../shared/model.ts';

interface Event {
  key: string;
  at: string;
  what: ReactNode;
}
export function Activity({ on, events = [] }: { on: string; events?: Event[] }) {
  const said = useComments(on).map((c) => ({ key: c.id, at: c.at, what: <Said comment={c} /> }));
  const all = [...events, ...said].sort((a, b) => (a.at < b.at ? -1 : 1));
  return (
    <section>
      <h2>Activity</h2>
      <ol className="acts">
        {all.map((e) => (
          <li key={e.key}>{e.what}</li>
        ))}
      </ol>
      <Say on={on} />
    </section>
  );
}
export function TicketActivity({ ticket: t }: { ticket: Ticket }) {
  const person = usePerson();
  const rounds = useRounds(t.id);
  const events: Event[] = [
    {
      key: 'made',
      at: t.at,
      what: (
        <Happened mark={<Symbol name="ticket" size={15} />} at={t.at}>
          <b>{person(t.by ?? '').first}</b> made this ticket
        </Happened>
      ),
    },
    ...(t.log ?? []).map((l, i) => ({
      key: `log-${i}`,
      at: l.at,
      what: (
        <Happened mark={<Ring stage={l.s} />} at={l.at}>
          Moved to <b>{stageOf(l.s).name}</b>
        </Happened>
      ),
    })),
    ...rounds.map((r, i) => ({ key: r.id, at: r.at, what: <NewRound round={r} n={i + 1} latest={i === rounds.length - 1} /> })),
  ];
  return <Activity on={t.id} events={events} />;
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
function NewRound({ round: r, n, latest }: { round: Round; n: number; latest: boolean }) {
  const person = usePerson();
  const feedback = useFeedback(r.id);
  return (
    <Happened mark={<Symbol name="refresh" size={15} />} at={r.at}>
      <b>{person(r.by ?? '').first}</b> shared{' '}
      <button type="button" className="to" {...press(() => go(`${r.t}~${n}`))}>
        round {n}
      </button>
      , {roundWord(r, latest, feedback).toLowerCase()}
    </Happened>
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

/** Writing something, and if it changes how the work is going, saying so. */
function Say({ on }: { on: string }) {
  const me = useBasil((s) => s.me);
  const maySetHealth = useLevel('tickets') === 2;
  const [text, setText] = useState('');
  const [health, setHealth] = useState<Health>();
  const box = useRef<HTMLDivElement>(null);
  const ready = !!text.trim();
  const send = () => {
    if (!ready) return;
    addComment(on, text.trim(), health);
    setText('');
    setHealth(undefined);
  };
  return (
    <div className="saybox" ref={box}>
      <Avatar who={me} size={28} />
      <div>
        <GrowingText
          aria-label="Write a comment"
          placeholder="Write a comment or an update"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return;
            e.preventDefault();
            send();
          }}
        />
        <div className="row">
          {maySetHealth && (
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
          <button type="button" className={cx('ib send', ready && 'ready')} aria-label="Send" disabled={!ready} onClick={send}>
            <Symbol name="send" size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
