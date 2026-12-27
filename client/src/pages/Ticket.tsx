// One ticket: what it is and the design on the left, everything said about it on the right.
import { useState, type ReactNode } from 'react';
import { stageOf, type Round, type Ticket } from '../../../shared/model.ts';
import { patch, useBasil, useLevel, useMayChange } from '../data/store.ts';
import { handTo, isWaiting, pickUp, removeTicket, setStatus, statusOf, useRounds } from '../data/work.ts';
import { go, toast, write } from '../nav.ts';
import { AddLine, Bar, Check, cx, IconButton, Switch } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { DuePicker } from '../parts/Calendar.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { PersonPicker, PlacePicker, SizePicker, StatusPicker, TagPicker, TeamPicker } from '../parts/pickers.tsx';
import { Revision } from '../parts/Revision.tsx';
import { TicketTasks } from '../parts/Tasks.tsx';
import { Editable } from '../parts/text.tsx';
import { pinsOf, TicketThread, useChapters } from '../thread/TicketThread.tsx';
import { NextRound } from './NextRound.tsx';

type Save = (change: Partial<Ticket>) => void;

export function TicketPage({ ticket: t, onBack }: { ticket: Ticket; onBack: () => void }) {
  const rounds = useRounds(t.id);
  const chapters = useChapters(t.id);
  // Until you choose another, the latest revision is on show, also when a new one arrives.
  const [chosen, setChosen] = useState('');
  const open = rounds.find((r) => r.id === chosen) ?? rounds.at(-1);
  const [picked, setPicked] = useState('');
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState(false);
  const save: Save = (change) => patch('tickets', t.id, change);
  const isDesigner = useLevel('tickets') === 2;
  const mayEdit = useMayChange('tickets', t);
  const show = (r: Round) => setChosen(r === rounds.at(-1) ? '' : r.id);
  const remove = () => {
    const undo = removeTicket(t);
    onBack();
    toast(`${t.no} deleted`, 'Undo', undo);
  };
  return (
    <>
      <Bar title={<span className="mut">{t.no}</span>} onBack={onBack}>
        {isDesigner && isWaiting(t) && (
          <button type="button" className="btn pri" onClick={() => toast(`You picked up ${t.title}`, 'Undo', pickUp(t))}>
            Pick up
          </button>
        )}
        <Menu className="ib" label="More" end button={<Dots />}>
          {(close) => (
            <ul>
              <MenuItem onClick={() => (close(), write({ link: t.id }))}>
                <Symbol name="send" size={16} />
                Send to someone
              </MenuItem>
              {mayEdit && (
                <MenuItem red onClick={remove}>
                  <Symbol name="trash" size={16} />
                  Delete ticket
                </MenuItem>
              )}
            </ul>
          )}
        </Menu>
      </Bar>
      <div className="tk-split">
        <article>
          <fieldset disabled={!mayEdit}>
            <Editable className="h-title" label="Title" value={t.title} onSave={(title) => save({ title })} />
            <div className="facts">
              <StatusPicker value={statusOf(t)} disabled={!isDesigner} onChange={(status) => setStatus(t, status)} />
              <PersonPicker value={t.who} disabled={!isDesigner} onChange={(who) => handTo(t, who)} />
              {isWaiting(t) && t.from !== 'design' && <TeamPicker value={t.from} onChange={(from) => save({ from })} />}
              <DuePicker value={t.due} onChange={(due) => save({ due })} />
              {(isDesigner || !!t.project || !!t.sprint) && (
                <PlacePicker value={{ project: t.project ?? '', sprint: t.sprint ?? '' }} disabled={!isDesigner} onChange={save} />
              )}
              <button type="button" className="ghost" aria-expanded={more} onClick={() => setMore(!more)}>
                {more ? 'Less' : 'More'}
              </button>
            </div>
            {more && <Details ticket={t} save={save} />}
            <Editable
              multiline
              className="lead"
              label="Brief"
              placeholder="What is this for, and what would make it great?"
              value={t.brief}
              onSave={(brief) => save({ brief })}
            />
          </fieldset>
          <Revision
            ticket={t}
            rounds={rounds}
            open={open}
            pins={pinsOf(chapters.find((c) => c.round === open)?.posts)}
            picked={picked}
            onPick={setPicked}
            onOpen={show}
            onShare={() => setAdding(true)}
          />
          {isDesigner && <TicketTasks ticket={t.id} />}
        </article>
        <TicketThread ticket={t} open={open} onOpen={show} picked={picked} onPick={setPicked} onShare={() => setAdding(true)} />
      </div>
      {adding && <NextRound ticket={t} onClose={() => setAdding(false)} />}
    </>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

/** What most tickets never need, out of the way until you ask for it. */
function Details({ ticket: t, save }: { ticket: Ticket; save: Save }) {
  const isDesigner = useLevel('tickets') === 2;
  const tomato = !t.tom ? 'Only the design team sees this' : `Engineering sees it as “${t.tomState || stageOf(t.stage).tomato}”`;
  return (
    <dl className="details">
      <Fact name="Asked by">
        <TeamPicker value={t.from} onChange={(from) => save({ from })} />
      </Fact>
      <Fact name="Size">
        <SizePicker value={t.size} onChange={(size) => save({ size })} />
      </Fact>
      <Fact name="Tags">
        <TagPicker ids={t.tags} onChange={(tags) => save({ tags })} />
      </Fact>
      {isDesigner && (
        <>
          <Fact name="Tomato">
            <Switch on={!!t.tom} label="Show in Tomato" onClick={() => save({ tom: t.tom ? '' : 'TOM' })} />
            <span className="mut">{tomato}</span>
          </Fact>
          <Fact name="Before hand-off">
            <BeforeHandOff ticket={t} save={save} />
          </Fact>
        </>
      )}
      <LinkedNotes ticket={t.id} />
    </dl>
  );
}

function LinkedNotes({ ticket }: { ticket: string }) {
  const team = useBasil((s) => s.notes);
  const mine = useBasil((s) => s.mynotes);
  const linked = [...team, ...mine].filter((n) => n.tk === ticket);
  if (!linked.length) return null;
  return (
    <Fact name="Notes">
      {linked.map((n) => (
        <button type="button" key={n.id} className="chip" onClick={() => go(`notes/${n.id}`)}>
          <Symbol name="page" size={16} />
          {n.title || 'Untitled'}
        </button>
      ))}
    </Fact>
  );
}

/** A short checklist of what must be settled before engineering gets the design. */
function BeforeHandOff({ ticket: t, save }: { ticket: Ticket; save: Save }) {
  const items = t.open ?? [];
  return (
    <ul className="list">
      {items.map((item, i) => (
        <li key={`${i}${item.text}`}>
          <Check
            on={item.done}
            label={item.text}
            onClick={() => save({ open: items.map((x) => (x === item ? { ...x, done: !x.done } : x)) })}
          />
          <span className={cx('grow', item.done && 'done-t')}>{item.text}</span>
          <IconButton
            icon="x"
            size={15}
            className="act"
            label={`Remove ${item.text}`}
            onClick={() => save({ open: items.filter((x) => x !== item) })}
          />
        </li>
      ))}
      <li>
        <AddLine placeholder="Something to settle first" onAdd={(text) => save({ open: [...items, { text, done: false }] })} />
      </li>
    </ul>
  );
}
