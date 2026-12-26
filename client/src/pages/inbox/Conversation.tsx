// A conversation between people: what was said, what was shared, and a box to answer.
import { useLayoutEffect, useRef, useState } from 'react';
import type { Letter, Who } from '../../../../shared/model.ts';
import { send, unsend, type Thread } from '../../data/inbox.ts';
import { usePerson } from '../../data/people.ts';
import { put, useBasil, useLevel } from '../../data/store.ts';
import { dayOf, longDay, when } from '../../data/time.ts';
import { addTask } from '../../data/work.ts';
import { compose, toast } from '../../nav.ts';
import { Avatar, cx, IconButton } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { LinkCard } from '../../parts/LinkCard.tsx';
import { Dots, Menu, MenuItem } from '../../parts/overlay.tsx';
import { PeoplePicker } from '../../parts/pickers.tsx';
import { ShareMenu } from '../../parts/ShareMenu.tsx';
import { GrowingText } from '../../parts/text.tsx';
import { titleOf } from './Outside.tsx';
import { ThreadBar } from './ThreadBar.tsx';

/** What you have started to write, so looking at another conversation doesn't lose it. */
const unsent = new Map<string, { text: string; link?: string }>();
/** Messages from one person this close together are read as one. */
const TOGETHER = 5 * 60_000;

export function Conversation({ thread: t }: { thread: Thread }) {
  const person = usePerson();
  const me = useBasil((s) => s.me);
  const [people, setPeople] = useState<Who[]>();
  const to = people ?? t.people;
  const end = useRef<HTMLDivElement>(null);
  const count = t.letters.length;
  useLayoutEffect(() => {
    const body = end.current!;
    body.scrollTop = body.scrollHeight;
  }, [count]);
  return (
    <>
      <ThreadBar thread={t} title={t.subject || t.people.map((p) => person(p).name).join(', ')}>
        <PeoplePicker value={[me, ...to]} onChange={(next) => next.some((p) => p !== me) && setPeople(next.filter((p) => p !== me))} />
      </ThreadBar>
      <div className="body" ref={end}>
        <ol className="letters">
          {t.letters.map((l, i) => {
            const before = t.letters[i - 1];
            const newDay = !before || dayOf(new Date(before.at)) !== dayOf(new Date(l.at));
            const follows = !newDay && before.who === l.who && Date.parse(l.at) - Date.parse(before.at) < TOGETHER;
            return (
              <li key={l.id}>
                {newDay && <p className="dayline">{dayOf(new Date(l.at)) === dayOf() ? 'Today' : longDay(l.at)}</p>}
                <Said letter={l} follows={follows} />
              </li>
            );
          })}
        </ol>
      </div>
      <Reply id={t.id} to={to} onSent={() => setPeople(undefined)} />
    </>
  );
}

function Said({ letter: l, follows }: { letter: Letter; follows: boolean }) {
  const { name, team } = usePerson()(l.who);
  const mine = useBasil((s) => s.me === l.who);
  const mayAsk = useLevel('tickets') > 0;
  const takeBack = () => {
    unsend(l);
    toast('Message taken back', 'Undo', () => put('letters', l));
  };
  return (
    <article className={cx('letter', follows && 'follows')}>
      {follows ? <span /> : <Avatar who={l.who} size={34} />}
      <div>
        {!follows && (
          <header>
            <b>{name}</b>
            <time className="mut">{when(l.at)}</time>
          </header>
        )}
        {l.text && <p>{l.text}</p>}
        {l.link && <LinkCard link={l.link} />}
      </div>
      <Menu className="ib act" end label="What to do with this message" button={<Dots />}>
        {(close) => (
          <ul>
            {mayAsk && l.text && (
              <MenuItem
                onClick={() => (close(), compose({ kind: 'ticket', title: titleOf(l.text), brief: `${name}: ${l.text}`, from: team }))}
              >
                <Symbol name="ticket" size={16} />
                Make a ticket
              </MenuItem>
            )}
            {l.text && (
              <MenuItem onClick={() => (close(), addTask(titleOf(l.text)), toast('Added to your tasks'))}>
                <Symbol name="todo" size={16} />
                Add to my tasks
              </MenuItem>
            )}
            {mine && (
              <MenuItem red onClick={() => (close(), takeBack())}>
                <Symbol name="undo" size={16} />
                Take back
              </MenuItem>
            )}
          </ul>
        )}
      </Menu>
    </article>
  );
}

function Reply({ id, to, onSent }: { id: string; to: Who[]; onSent: () => void }) {
  const person = usePerson();
  const [draft, setDraft] = useState(() => unsent.get(id) ?? { text: '' });
  const change = (next: typeof draft) => {
    setDraft(next);
    if (next.text || next.link) unsent.set(id, next);
    else unsent.delete(id);
  };
  const text = draft.text.trim();
  const ready = !!text || !!draft.link;
  const submit = () => {
    if (!ready) return;
    send({ chat: id, to, text, link: draft.link });
    change({ text: '' });
    onSent();
  };
  return (
    <div className="reply">
      <div>
        {draft.link && <LinkCard link={draft.link} onRemove={() => change({ text: draft.text })} />}
        <GrowingText
          aria-label="Reply"
          placeholder={`Reply to ${to.map((p) => person(p).first).join(', ')}`}
          value={draft.text}
          onChange={(e) => change({ ...draft, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            submit();
          }}
        />
        <div className="row">
          <ShareMenu onPick={(link) => change({ ...draft, link })} />
          <span className="grow" />
          <IconButton icon="up" size={17} label="Send" className={cx('send', ready && 'ready')} disabled={!ready} onClick={submit} />
        </div>
      </div>
    </div>
  );
}
