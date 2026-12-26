import { useState, type ReactNode } from 'react';
import { stageOf, type Ticket } from '../../../shared/model.ts';
import { patch, useBasil, useLevel, useMayChange } from '../data/store.ts';
import { longDay } from '../data/time.ts';
import { handTo, moveTicket, removeTicket, useGoing, useRounds } from '../data/work.ts';
import { go, toast, write } from '../nav.ts';
import { TicketThread } from '../parts/Activity.tsx';
import { AddLine, Bar, Check, cx, HealthMark, IconButton, Switch } from '../parts/basics.tsx';
import { Icon, Symbol } from '../parts/icons.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { TicketTasks } from '../parts/Tasks.tsx';
import { PickedUp } from '../parts/PickedUp.tsx';
import { DuePicker, PersonPicker, PlacePicker, SizePicker, StagePicker, TagPicker, TeamPicker } from '../parts/pickers.tsx';
import { Editable } from '../parts/text.tsx';
import { NextRound } from './NextRound.tsx';

export function TicketPage({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  const [adding, setAdding] = useState(false);
  const save = (change: Partial<Ticket>) => patch('tickets', t.id, change);
  const isDesigner = useLevel('tickets') === 2;
  const mayEdit = useMayChange('tickets', t);
  const mayReview = useLevel('reviews') === 2;
  const going = useGoing()(t);
  const remove = () => {
    const undo = removeTicket(t);
    go('tickets');
    toast(`${t.no} deleted`, 'Undo', undo);
  };
  return (
    <>
      <Bar title={t.no} sub={`Started ${longDay(t.at)}`} onBack={() => go('tickets')}>
        <IconButton icon="send" label="Send to someone" onClick={() => write({ link: t.id })} />
        {mayReview && (
          <button type="button" className="btn pri" onClick={() => setAdding(true)}>
            {rounds.length ? `Share iteration ${rounds.length + 1}` : 'Share a design'}
          </button>
        )}
        {mayEdit && (
          <Menu className="ib" label="More" end button={<Dots />}>
            {() => (
              <ul>
                <MenuItem red onClick={remove}>
                  Delete ticket
                </MenuItem>
              </ul>
            )}
          </Menu>
        )}
      </Bar>
      <div className="body">
        <div className="page tk">
          <fieldset disabled={!mayEdit} className="tk-top">
            <Editable className="h-title" label="Title" value={t.title} onSave={(title) => save({ title })} />
            <Editable
              multiline
              className="lead"
              label="Brief"
              placeholder="What is this for, and what would make it great?"
              value={t.brief}
              onSave={(brief) => save({ brief })}
            />
          </fieldset>
          <aside className="rail">
            <PickedUp ticket={t} />
            <fieldset disabled={!mayEdit}>
              <dl>
                <Prop name="Status">
                  <StagePicker value={t.stage} disabled={!isDesigner} onChange={(stage) => moveTicket(t, stage)} />
                </Prop>
                {going && (
                  <Prop name="Going">
                    <HealthMark health={going.health} />
                  </Prop>
                )}
                <Prop name="Designer">
                  <PersonPicker value={t.who} disabled={!isDesigner} onChange={(who) => handTo(t, who)} />
                </Prop>
                <Prop name="Asked by">
                  <TeamPicker value={t.from} onChange={(from) => save({ from })} />
                </Prop>
                <Prop name="Needed by">
                  <DuePicker none="No date" value={t.due} onChange={(due) => save({ due })} />
                </Prop>
                <Prop name="Size">
                  <SizePicker value={t.size} onChange={(size) => save({ size })} />
                </Prop>
                {(isDesigner || !!t.tags?.length) && (
                  <Prop name="Tags">
                    <TagPicker ids={t.tags} onChange={(tags) => save({ tags })} />
                  </Prop>
                )}
                {(isDesigner || !!t.project || !!t.sprint) && (
                  <Prop name="Part of">
                    <PlacePicker value={{ project: t.project ?? '', sprint: t.sprint ?? '' }} disabled={!isDesigner} onChange={save} />
                  </Prop>
                )}
                {isDesigner && (
                  <Prop name="Tomato">
                    <TomatoMenu ticket={t} save={save} />
                  </Prop>
                )}
              </dl>
            </fieldset>
            {isDesigner && !!t.open?.length && <BeforeHandOff ticket={t} save={save} />}
            <LinkedNotes ticket={t.id} />
          </aside>
          <div className="tk-main">
            {isDesigner && <TicketTasks ticket={t.id} />}
            <TicketThread ticket={t} onShare={() => setAdding(true)} />
          </div>
        </div>
      </div>
      {adding && <NextRound ticket={t} onClose={() => setAdding(false)} />}
    </>
  );
}

export const Prop = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

type Save = (change: Partial<Ticket>) => void;
function TomatoMenu({ ticket: t, save }: { ticket: Ticket; save: Save }) {
  const name = !t.tom ? 'Not in Tomato' : t.tom === 'TOM' ? 'Tomato' : t.tom;
  return (
    <Menu
      label={`Tomato: ${name}`}
      button={
        <>
          <Icon name="tomato" size={20} />
          {name}
        </>
      }
    >
      {() => (
        <div className="tom">
          <label className="row">
            <span className="grow">Show in Tomato</span>
            <Switch on={!!t.tom} label="Show in Tomato" onClick={() => save({ tom: t.tom ? '' : 'TOM' })} />
          </label>
          <p className="mut">
            {t.tom ? `Engineering sees it as “${t.tomState || stageOf(t.stage).tomato}”.` : 'Only the design team sees this ticket.'}
          </p>
        </div>
      )}
    </Menu>
  );
}
function LinkedNotes({ ticket }: { ticket: string }) {
  const team = useBasil((s) => s.notes);
  const mine = useBasil((s) => s.mynotes);
  return [...team, ...mine]
    .filter((n) => n.tk === ticket)
    .map((n) => (
      <a key={n.id} className="chip" href={`#notes/${n.id}`}>
        <Symbol name="page" size={16} />
        {n.title || 'Untitled'}
      </a>
    ));
}

/** A short checklist of what must be settled before engineering gets the design. */
function BeforeHandOff({ ticket: t, save }: { ticket: Ticket; save: Save }) {
  const items = t.open ?? [];
  return (
    <section>
      <h3>Before hand-off</h3>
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
      </ul>
      <AddLine placeholder="Add something to settle first" onAdd={(text) => save({ open: [...items, { text, done: false }] })} />
    </section>
  );
}
