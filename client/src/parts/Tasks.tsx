// Your own tasks. They stand on their own in Today, or inside a ticket as your steps for it. Nobody else sees them.
import type { Task } from '../../../shared/model.ts';
import { drop, patch, put, useBasil } from '../data/store.ts';
import { addTask, useTicket } from '../data/work.ts';
import { compose, go, press, toast } from '../nav.ts';
import { AddLine, Check, cx, IconButton, Tags } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { SizePicker } from './pickers.tsx';

export const OnlyYou = () => (
  <span className="mut" title="Only you see these">
    <Symbol name="lock" size={14} />
    Only you
  </span>
);

export function TaskRow({ task: t, inTicket }: { task: Task; inTicket?: boolean }) {
  const ticket = useTicket(inTicket ? '' : (t.t ?? ''));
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
      {ticket && (
        <button type="button" className="step-of" title={ticket.title} {...press(() => go(ticket.id))}>
          <Symbol name="ticket" size={14} />
          <span className="one">{ticket.title}</span>
        </button>
      )}
      <span className="grow" />
      <span className="act">
        <SizePicker value={t.size ?? 1} onChange={(size) => patch('tasks', t.id, { size })} />
      </span>
      {!t.done && !inTicket && !ticket && (
        <button type="button" className="btn sml act" onClick={() => compose({ kind: 'ticket', title: t.text, tags: t.tags, task: t })}>
          Make ticket
        </button>
      )}
      <IconButton icon="x" size={15} className="act" label={`Delete ${t.text}`} onClick={remove} />
    </li>
  );
}

export function TicketTasks({ ticket }: { ticket: string }) {
  const tasks = useBasil((s) => s.tasks)
    .filter((t) => t.t === ticket)
    .sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order);
  return (
    <section className="my-steps">
      <h2>
        My tasks <OnlyYou />
      </h2>
      <ul className="list">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} inTicket />
        ))}
      </ul>
      <AddLine placeholder="Add a step for yourself" onAdd={(text) => addTask(text, [], ticket)} />
    </section>
  );
}
