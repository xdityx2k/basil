// The inbox: what needs you, as one list to work through, and next to it the task you picked with a place to answer.
import { useEffect, useState } from 'react';
import { usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { ago } from '../data/time.ts';
import { see, useTodos, type Todo } from '../data/todo.ts';
import { addTask } from '../data/work.ts';
import { compose, go, press, useRoute } from '../nav.ts';
import { AddLine, Avatar, Check, Corner, cx, Segments } from '../parts/basics.tsx';
import { Divider } from '../parts/Divider.tsx';
import { Icon, Symbol } from '../parts/icons.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { useWide } from '../parts/wide.ts';
import { useOpenApp } from '../where.ts';
import { Conversation } from './inbox/Conversation.tsx';
import { Outside } from './inbox/Outside.tsx';
import { PasteChat } from './inbox/PasteChat.tsx';
import { MyTask } from './inbox/MyTask.tsx';
import { finishAndSay } from './inbox/TodoBar.tsx';
import { TicketPage } from './Ticket.tsx';

const ICONS: Record<string, string> = { WhatsApp: 'whatsapp', Figma: 'figma', Tomato: 'tomato', Agent: 'agents' };
const LISTS = [
  { id: 'todo', name: 'To do' },
  { id: 'done', name: 'Done' },
] as const;

const back = () => go('inbox');

export default function Inbox() {
  const id = useRoute().rest;
  const todos = useTodos();
  const onScreen = useOpenApp() === 'inbox';
  const wide = useWide();
  const [list, setList] = useState<(typeof LISTS)[number]['id']>('todo');
  const [pasting, setPasting] = useState(false);
  const mayPaste = useLevel('inbox') === 2;
  const listed = todos.filter((t) => t.done === (list === 'done'));
  const picked = todos.find((t) => t.id === id);
  // With room for both, there is always something to read.
  const shown = picked ?? (wide ? listed[0] : undefined);
  useEffect(() => {
    if (picked && onScreen) see(picked);
  }, [picked, onScreen]);
  return (
    <div className={cx('split', 'inbox', picked && 'open')}>
      <section className="side" aria-label="Inbox">
        <header className="bar">
          <h1>Inbox</h1>
          <span className="grow" />
          <Segments label="Show" value={list} options={LISTS} onChange={setList} />
          <Menu className="ib" label="More" end button={<Dots />}>
            {(close) => (
              <ul>
                <MenuItem onClick={() => (close(), compose({ kind: 'task' }))}>
                  <Symbol name="send" size={16} />
                  Send a task to someone
                </MenuItem>
                {mayPaste && (
                  <MenuItem onClick={() => (close(), setPasting(true))}>
                    <Symbol name="chat" size={16} />
                    Paste from WhatsApp
                  </MenuItem>
                )}
              </ul>
            )}
          </Menu>
          {!wide && <Corner />}
        </header>
        {list === 'todo' && <AddLine placeholder="Add a task" onAdd={(text) => addTask(text)} />}
        <ul className="scr">
          {listed.map((t) => (
            <Row key={t.id} todo={t} on={t === shown} />
          ))}
          {!listed.length && <li className="empty pad">{list === 'todo' ? 'You’re all caught up.' : 'Nothing done yet.'}</li>}
        </ul>
        {wide && <Divider of="inbox" label="the list" />}
      </section>
      <div className="pane">
        {shown?.kind === 'ticket' && <TicketPage key={shown.id} ticket={shown.ticket} onBack={back} />}
        {shown?.kind === 'task' && <MyTask key={shown.id} todo={shown} task={shown.task} />}
        {shown?.kind === 'thread' &&
          (shown.thread.message ? (
            <Outside key={shown.id} todo={shown} thread={shown.thread} />
          ) : (
            <Conversation key={shown.id} todo={shown} thread={shown.thread} />
          ))}
        {!shown && (
          <div className="pane mid">
            <Icon name="inbox" size={72} />
            <p className="mut">Nothing is waiting for you.</p>
          </div>
        )}
      </div>
      {pasting && <PasteChat onClose={() => setPasting(false)} />}
    </div>
  );
}

function Row({ todo: t, on }: { todo: Todo; on: boolean }) {
  const me = useBasil((s) => s.me);
  const person = usePerson();
  const src = t.kind === 'thread' ? t.thread.message?.src : '';
  const from = t.who && t.who !== me ? person(t.who).first : '';
  const last = t.kind === 'thread' && t.thread.who === me ? 'You' : from;
  const says = [last, t.says].filter(Boolean).join(': ') || (t.kind === 'ticket' ? t.ticket.no : 'Only you see this');
  return (
    <li className={cx('todo', t.unread && 'unread', on && 'on')}>
      <Check on={t.done} label={t.title} onClick={() => finishAndSay(t)} />
      <button type="button" aria-current={on} {...press(() => go(`inbox/${t.id}`))}>
        <span className="grow">
          <b className="one">{t.title}</b>
          <span className="mut one">{says}</span>
        </span>
        <span className="end">
          <time className="mut">{t.at && ago(t.at)}</time>
          {src ? <Icon name={ICONS[src] ?? 'inbox'} size={20} /> : from && <Avatar who={t.who} size={20} />}
        </span>
      </button>
    </li>
  );
}
