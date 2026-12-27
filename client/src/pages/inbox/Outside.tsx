// One message from WhatsApp, Figma, Tomato or an agent, and the work it can become.
import { useState } from 'react';
import type { TeamId, Ticket } from '../../../../shared/model.ts';
import { archive, bringBack, type Thread } from '../../data/inbox.ts';
import { personIn, usePerson } from '../../data/people.ts';
import { drop, patch, useBasil, useLevel } from '../../data/store.ts';
import { stamp } from '../../data/time.ts';
import { titleOf, type Todo } from '../../data/todo.ts';
import { addFeedback, addRound, addTask, makeTicket, roundsOf } from '../../data/work.ts';
import { go, toast } from '../../nav.ts';
import { Avatar } from '../../parts/basics.tsx';
import { LinkCard } from '../../parts/LinkCard.tsx';
import { Menu, MenuItem } from '../../parts/overlay.tsx';
import { TagPicker, TeamPicker } from '../../parts/pickers.tsx';
import { Editable } from '../../parts/text.tsx';
import { TodoBar } from './TodoBar.tsx';

export function Outside({ todo, thread }: { todo: Todo; thread: Thread }) {
  const m = thread.message!;
  const name = usePerson()(m.who).name;
  const mayChange = useLevel('inbox') === 2;
  return (
    <>
      <TodoBar todo={todo} />
      <div className="body">
        <div className="read">
          <div className="row">
            <Avatar who={m.who} size={36} />
            <b className="grow">{name}</b>
            <span className="mut nw">
              {m.src}, {stamp(thread.time)}
            </span>
          </div>
          <blockquote>{m.text}</blockquote>
          {m.made ? <LinkCard link={m.made} /> : mayChange && <Turn thread={thread} name={name} />}
        </div>
      </div>
    </>
  );
}

function Turn({ thread, name }: { thread: Thread; name: string }) {
  const m = thread.message!;
  const tickets = useBasil((s) => s.tickets);
  const title = m.suggest || titleOf(m.text);
  const senderTeam = useBasil((s) => personIn(s.people, m.who).team);
  const [chosenTeam, setTeam] = useState<TeamId>();
  const team = chosenTeam ?? senderTeam;
  const became = (t: Ticket, text: string) => {
    patch('messages', m.id, { made: t.id });
    toast(text, 'Open', () => go(t.id));
  };
  const toTicket = () => {
    const t = makeTicket({ title, from: team, tags: m.tags ?? [], brief: `${name} on ${m.src}: ${m.text}` });
    became(t, `${t.no} created`);
  };
  const toTask = () => {
    const task = addTask(title, m.tags);
    archive(m.id);
    toast('Added to your tasks', 'Undo', () => {
      if (task) drop('tasks', task.id);
      bringBack(m.id);
    });
  };
  const toFeedback = (t: Ticket) => {
    addFeedback(roundsOf(t.id).at(-1) ?? addRound(t.id), m.text, { who: m.who, src: m.src });
    became(t, `Added to ${t.title}`);
  };
  // The ticket it is about comes first, then the ones in feedback.
  const rank = (t: Ticket) => (t.id === m.fb ? 2 : t.stage === 'feedback' ? 1 : 0);
  return (
    <div className="turn">
      <h3>Turn it into work</h3>
      <Editable className="t-title" label="Title" value={title} onSave={(suggest) => patch('messages', m.id, { suggest })} />
      <div className="row wrap tight">
        <TeamPicker value={team} onChange={setTeam} />
        <TagPicker ids={m.tags} onChange={(tags) => patch('messages', m.id, { tags })} />
      </div>
      <div className="row wrap">
        <button type="button" className="btn pri" onClick={toTicket}>
          Create ticket
        </button>
        <button type="button" className="btn" onClick={toTask}>
          Add to my tasks
        </button>
        {tickets.length > 0 && (
          <Menu className="btn" button="Add as feedback">
            {() => (
              <ul className="scr">
                {tickets
                  .toSorted((a, b) => rank(b) - rank(a))
                  .map((t) => (
                    <MenuItem key={t.id} onClick={() => toFeedback(t)}>
                      {t.title}
                    </MenuItem>
                  ))}
              </ul>
            )}
          </Menu>
        )}
      </div>
    </div>
  );
}
