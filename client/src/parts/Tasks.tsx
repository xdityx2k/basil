// Your own steps for a ticket. Nobody else sees them.
import type { Task } from '../../../shared/model.ts';
import { drop, patch, put, useBasil } from '../data/store.ts';
import { addTask } from '../data/work.ts';
import { toast } from '../nav.ts';
import { AddLine, Check, cx, IconButton } from './basics.tsx';

function TaskRow({ task: t }: { task: Task }) {
  const remove = () => {
    drop('tasks', t.id);
    toast('Step deleted', 'Undo', () => put('tasks', t));
  };
  return (
    <li>
      <Check on={t.done} label={t.text} onClick={() => patch('tasks', t.id, { done: !t.done })} />
      <span className={cx('grow', t.done && 'done-t')}>{t.text}</span>
      <IconButton icon="x" size={15} className="act" label={`Delete ${t.text}`} onClick={remove} />
    </li>
  );
}

/** Your own steps for a ticket. */
export function TicketTasks({ ticket }: { ticket: string }) {
  const tasks = useBasil((s) => s.tasks)
    .filter((t) => t.t === ticket)
    .sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order);
  return (
    <section className="my-steps">
      <ul className="list">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} />
        ))}
      </ul>
      <AddLine placeholder="Add a step, only for you" onAdd={(text) => addTask(text, [], ticket)} />
    </section>
  );
}
