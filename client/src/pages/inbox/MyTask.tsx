// One of your own tasks. It stays with you until you ask someone about it, or make it a ticket.
import { useState } from 'react';
import type { Task, Who } from '../../../../shared/model.ts';
import { send } from '../../data/inbox.ts';
import { drop, patch, useLevel } from '../../data/store.ts';
import type { Todo } from '../../data/todo.ts';
import { compose, go } from '../../nav.ts';
import { Symbol } from '../../parts/icons.tsx';
import { TagPicker } from '../../parts/pickers.tsx';
import { ReplyBox } from '../../parts/ReplyBox.tsx';
import { Editable } from '../../parts/text.tsx';
import { ToField } from '../../parts/ToField.tsx';
import { TodoBar } from './TodoBar.tsx';

export function MyTask({ todo, task: t }: { todo: Todo; task: Task }) {
  const [to, setTo] = useState<Who[]>([]);
  const mayAsk = useLevel('tickets') > 0;
  const ask = (text: string, link?: string) => {
    const { chat } = send({ to, subject: t.text, text, link });
    // The conversation takes its place on your list.
    drop('tasks', t.id);
    go(`inbox/${chat}`);
  };
  return (
    <>
      <TodoBar todo={todo}>
        {mayAsk && !t.done && (
          <button type="button" className="btn" onClick={() => compose({ kind: 'ticket', title: t.text, tags: t.tags, task: t })}>
            Make ticket
          </button>
        )}
      </TodoBar>
      <div className="body">
        <article className="page tk">
          <Editable className="h-title" label="Task" value={t.text} onSave={(text) => patch('tasks', t.id, { text })} />
          <div className="facts">
            <TagPicker ids={t.tags} onChange={(tags) => patch('tasks', t.id, { tags })} />
            <span className="mut row tight">
              <Symbol name="lock" size={15} />
              Only you see this
            </span>
          </div>
        </article>
      </div>
      <ReplyBox id={t.id} placeholder="Ask someone about this" ready={to.length > 0} onSend={ask}>
        <ToField value={to} onChange={setTo} />
      </ReplyBox>
    </>
  );
}
