// Everything for the day on one screen: designs waiting for feedback, your own tasks, and what the team wants to finish.
import { useState } from 'react';
import type { Task, Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { warm } from '../data/pictures.ts';
import { drop, get, patch, put, useBasil } from '../data/store.ts';
import { dayOf } from '../data/time.ts';
import { addTask, coverOf, newId, useRounds } from '../data/work.ts';
import { compose, go, press, toast } from '../nav.ts';
import { AddLine, Avatar, Bar, Check, cx, IconButton, NewOnPhone, Picture, Tags } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const SHOWN = 3;

/** `hour` is when this was drawn, so the greeting and the date keep up with the day. */
export function Today({ hour: at }: { hour: number }) {
  const waiting = useBasil((s) => s.tickets).filter((t) => t.stage === 'feedback');
  const me = usePerson()(useBasil((s) => s.me));
  const hour = new Date(at).getHours();
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const n = waiting.length;
  return (
    <>
      <Bar title={new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
        <NewOnPhone />
      </Bar>
      <div className="body">
        <div className="page">
          <p className="hello">
            Good {part}
            {me.named && `, ${me.first}`}.{' '}
            <span>{n ? `${NUMBERS[n] ?? n} ${n === 1 ? 'design needs' : 'designs need'} feedback.` : 'No design is waiting on you.'}</span>
          </p>
          {n > 0 && (
            <div className="shots strip">
              {waiting.slice(0, SHOWN).map((t) => (
                <Waiting key={t.id} ticket={t} />
              ))}
            </div>
          )}
          {n > SHOWN && (
            <button type="button" className="ghost" {...press(() => go('reviews'))}>
              See all {n}
            </button>
          )}
          <div className="two">
            <Tasks />
            <Goals />
          </div>
        </div>
      </div>
    </>
  );
}

function Waiting({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  const person = usePerson();
  return (
    <button
      type="button"
      className="shot"
      onPointerEnter={() => warm(rounds.at(-1))}
      {...press(() => go(rounds.length ? `${t.id}~${rounds.length}` : t.id))}
    >
      <Picture round={coverOf(rounds)} phone={t.phone} />
      <span className="cap">
        <b>{t.title}</b>
        <span className="mut">
          Round {rounds.length || 1} by {person(t.who).first}
        </span>
      </span>
    </button>
  );
}

function Tasks() {
  const tasks = useBasil((s) => s.tasks).toSorted((a, b) => b.order - a.order);
  const [showDone, setShowDone] = useState(false);
  const done = tasks.filter((t) => t.done);
  return (
    <section>
      <h2>
        My tasks
        <span className="mut" title="Only you see these">
          <Symbol name="lock" size={14} />
          Only you
        </span>
      </h2>
      <AddLine placeholder="Add a task, use # for tags" onAdd={(text) => addTask(text)} />
      <ul className="list">
        {tasks
          .filter((t) => !t.done)
          .map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
      </ul>
      {done.length > 0 && (
        <button type="button" className="ghost" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
          {showDone ? 'Hide' : 'Show'} {done.length} done
        </button>
      )}
      {showDone && (
        <ul className="list">
          {done.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </ul>
      )}
    </section>
  );
}
function TaskRow({ task: t }: { task: Task }) {
  const flip = () => {
    patch('tasks', t.id, { done: !t.done });
    if (!t.done) toast('Done', 'Undo', () => patch('tasks', t.id, { done: false }));
  };
  const remove = () => {
    drop('tasks', t.id);
    toast('Task deleted', 'Undo', () => put('tasks', t));
  };
  return (
    <li>
      <Check on={t.done} label={t.text} onClick={flip} />
      <span className={cx('tx', t.done && 'done-t')}>{t.text}</span>
      <Tags ids={t.tags} />
      <span className="grow" />
      {!t.done && (
        <button type="button" className="btn sml act" onClick={() => compose({ kind: 'ticket', title: t.text, tags: t.tags, task: t })}>
          Make ticket
        </button>
      )}
      <IconButton icon="x" size={15} className="act" label={`Delete ${t.text}`} onClick={remove} />
    </li>
  );
}

function Goals() {
  const day = dayOf();
  const goals = useBasil((s) => s.goals).filter((g) => g.day === day);
  return (
    <section>
      <h2>Team goals today</h2>
      <AddLine
        placeholder="What will you finish today?"
        onAdd={(text) => put('goals', { id: newId('g'), who: get().me, text, done: false, day })}
      />
      <ul className="list">
        {goals.map((g) => (
          <li key={g.id}>
            <Check on={g.done} label={g.text} onClick={() => patch('goals', g.id, { done: !g.done })} />
            <span className={cx('grow', g.done && 'done-t')}>{g.text}</span>
            <IconButton
              icon="x"
              size={15}
              className="act"
              label={`Remove ${g.text}`}
              onClick={() => {
                drop('goals', g.id);
                toast('Goal removed', 'Undo', () => put('goals', g));
              }}
            />
            <Avatar who={g.who} />
          </li>
        ))}
      </ul>
    </section>
  );
}
