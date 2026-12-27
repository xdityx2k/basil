// The strip above something in the inbox that isn't a ticket.
import type { ReactNode } from 'react';
import { finish, type Todo } from '../../data/todo.ts';
import { go, toast } from '../../nav.ts';
import { Bar } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';

export const finishAndSay = (t: Todo) => toast(t.done ? 'Back on your list' : 'Done', 'Undo', finish(t));

export const TodoBar = ({ todo: t, children }: { todo: Todo; children?: ReactNode }) => (
  <Bar title={<span className="one">{t.title}</span>} onBack={() => go('inbox')}>
    {children}
    <button type="button" className="btn" onClick={() => finishAndSay(t)}>
      <Symbol name={t.done ? 'undo' : 'check'} size={16} />
      {t.done ? 'Not done' : 'Done'}
    </button>
  </Bar>
);
