import { useState } from 'react';
import { stageOf, type Round, type Ticket } from '../../../shared/model.ts';
import { warm } from '../data/pictures.ts';
import { patch, useBasil, useLevel, useMayChange } from '../data/store.ts';
import { longDay } from '../data/time.ts';
import { handTo, moveTicket, removeTicket, roundWord, useDecisions, useFeedback, useRounds } from '../data/work.ts';
import { go, press, toast } from '../nav.ts';
import { AddLine, Bar, Check, cx, IconButton, Picture, Switch } from '../parts/basics.tsx';
import { Icon, Symbol } from '../parts/icons.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { PickedUp } from '../parts/PickedUp.tsx';
import { DuePicker, PersonPicker, StagePicker, TagPicker, TeamPicker } from '../parts/pickers.tsx';
import { Editable } from '../parts/text.tsx';
import { NextRound } from './NextRound.tsx';

export function TicketPage({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  const decisions = useDecisions(t.id);
  const [adding, setAdding] = useState(false);
  const save = (change: Partial<Ticket>) => patch('tickets', t.id, change);
  const isDesigner = useLevel('tickets') === 2;
  const mayEdit = useMayChange('tickets', t);
  const mayReview = useLevel('reviews');
  const remove = () => {
    const undo = removeTicket(t);
    go('tickets');
    toast(`${t.no} deleted`, 'Undo', undo);
  };
  return (
    <>
      <Bar title={t.no} sub={`Started ${longDay(t.at)}`} onBack={() => go('tickets')}>
        {rounds.length > 0 && (
          <button
            type="button"
            className="btn pri"
            onPointerEnter={() => warm(rounds.at(-1))}
            {...press(() => go(`${t.id}~${rounds.length}`))}
          >
            Open review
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
          <fieldset disabled={!mayEdit}>
            <Editable className="h-title" label="Title" value={t.title} onSave={(title) => save({ title })} />
            <Editable
              multiline
              className="lead"
              label="Brief"
              placeholder="What is this for, and what would make it great?"
              value={t.brief}
              onSave={(brief) => save({ brief })}
            />
            <div className="row wrap props">
              <StagePicker value={t.stage} disabled={!isDesigner} onChange={(stage) => moveTicket(t, stage)} />
              <PersonPicker value={t.who} disabled={!isDesigner} onChange={(who) => handTo(t, who)} />
              <TeamPicker value={t.from} onChange={(from) => save({ from })} />
              <DuePicker value={t.due} onChange={(due) => save({ due })} />
              {(isDesigner || !!t.tags?.length) && <TagPicker ids={t.tags} onChange={(tags) => save({ tags })} />}
              {isDesigner && <TomatoMenu ticket={t} save={save} />}
              <LinkedNotes ticket={t.id} />
            </div>
          </fieldset>
          <PickedUp ticket={t} />

          {(mayReview === 2 || rounds.length > 0) && (
            <section>
              <h2>Rounds</h2>
              <div className="rounds">
                {rounds.map((r, i) => (
                  <RoundTile key={r.id} round={r} n={i + 1} latest={i === rounds.length - 1} phone={t.phone} />
                ))}
                {mayReview === 2 && (
                  <button type="button" className="rnd new" onClick={() => setAdding(true)}>
                    <span className="pic">
                      <Symbol name="plus" size={22} />
                    </span>
                    <b>{rounds.length ? 'Next round' : 'First round'}</b>
                  </button>
                )}
              </div>
            </section>
          )}

          {decisions.length > 0 && (
            <section>
              <h2>What was decided, and why</h2>
              <ol className="why">
                {decisions.map(({ round, n }) => (
                  <li key={round.id}>
                    <button type="button" onClick={() => go(`${t.id}~${n}`)}>
                      <span className="mut">Round {n}</span>
                      <span>
                        <b>{round.dec}</b>
                        {round.why && <span className="mut">{round.why}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {isDesigner && <BeforeHandOff ticket={t} save={save} />}
        </div>
      </div>
      {adding && <NextRound ticket={t} onClose={() => setAdding(false)} />}
    </>
  );
}

function RoundTile({ round, n, latest, phone }: { round: Round; n: number; latest: boolean; phone?: boolean }) {
  const feedback = useFeedback(round.id);
  return (
    <button type="button" className="rnd" onPointerEnter={() => warm(round)} {...press(() => go(`${round.t}~${n}`))}>
      <Picture round={round} phone={phone} />
      <b>Round {n}</b>
      <span className="mut">{roundWord(round, latest, feedback)}</span>
    </button>
  );
}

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
      <h2>Before hand-off</h2>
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
