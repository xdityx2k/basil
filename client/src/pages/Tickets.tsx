import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { memo, useState } from 'react';
import { create } from 'zustand';
import { STAGES, stageOf, type StageId, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { patch, useBasil } from '../data/store.ts';
import { coverOf, useRounds } from '../data/work.ts';
import { compose, go, press, toast } from '../nav.ts';
import { Avatar, Bar, cx, IconButton, NewOnPhone, Picture, plural, Ring, Segments, Tag, Tags } from '../parts/basics.tsx';
import { Icon, Symbol } from '../parts/icons.tsx';
import { Menu, MenuItem } from '../parts/overlay.tsx';

/** Kept while Basil is open, so coming back shows the same view. */
const useView = create<{ view: 'board' | 'list'; tag: string; who: string }>()(() => ({ view: 'board', tag: '', who: '' }));

export function Tickets() {
  const { view, tag, who } = useView();
  const person = usePerson();
  const all = useBasil((s) => s.tickets);
  const shown = all
    .filter((t) => (!tag || t.tags?.includes(tag)) && (!who || person(t.who).id === who))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const stages = STAGES.map((s) => ({ ...s, tickets: shown.filter((t) => t.stage === s.id) }));
  return (
    <>
      <Bar title="Tickets">
        <Filter />
        <Segments
          label="View"
          value={view}
          options={[
            { id: 'board', name: 'Board', icon: 'board' },
            { id: 'list', name: 'List', icon: 'list' },
          ]}
          onChange={(v) => useView.setState({ view: v })}
        />
        <NewOnPhone />
      </Bar>
      <div className="body">
        {view === 'board' ? (
          <Board stages={stages} />
        ) : (
          <div className="rows">
            {stages
              .filter((s) => s.tickets.length)
              .map((s) => (
                <section key={s.id}>
                  <header>
                    <Ring stage={s.id} />
                    <b>{s.name}</b>
                    <span className="mut">{s.tickets.length}</span>
                  </header>
                  {s.tickets.map((t) => (
                    <Line key={t.id} ticket={t} />
                  ))}
                </section>
              ))}
            {!shown.length && <p className="empty pad">{all.length ? 'No tickets match.' : 'No tickets yet. Make the first one.'}</p>}
          </div>
        )}
      </div>
    </>
  );
}

/** One button for every way to narrow the list. What is on shows as chips you can remove. */
function Filter() {
  const { tag, who } = useView();
  const tags = useBasil((s) => s.tags);
  const people = useBasil((s) => s.people);
  const person = usePerson();
  const active = tags.find((t) => t.id === tag);
  return (
    <>
      {who && (
        <button
          type="button"
          className="chip"
          aria-label={`Stop showing only ${person(who).name}`}
          onClick={() => useView.setState({ who: '' })}
        >
          <Avatar who={who} size={20} />
          {person(who).first}
          <Symbol name="x" size={13} />
        </button>
      )}
      {active && (
        <button
          type="button"
          className="chip"
          aria-label={`Stop showing only ${active.name}`}
          onClick={() => useView.setState({ tag: '' })}
        >
          <Tag tag={active} />
          <Symbol name="x" size={13} />
        </button>
      )}
      <Menu className="ib" label="Filter" end button={<Symbol name="filter" />}>
        {(close) => (
          <div className="scr">
            <h3>Designer</h3>
            <ul>
              {people.map((p) => (
                <MenuItem key={p.id} on={p.id === who} onClick={() => (useView.setState({ who: p.id === who ? '' : p.id }), close())}>
                  <Avatar who={p.id} size={22} />
                  {person(p.id).name}
                </MenuItem>
              ))}
            </ul>
            <h3>Tag</h3>
            <ul>
              {tags.map((t) => (
                <MenuItem key={t.id} on={t.id === tag} onClick={() => (useView.setState({ tag: t.id === tag ? '' : t.id }), close())}>
                  <Tag tag={t} />
                </MenuItem>
              ))}
            </ul>
          </div>
        )}
      </Menu>
    </>
  );
}

/* The board */
type Stage = (typeof STAGES)[number] & { tickets: Ticket[] };
function Board({ stages }: { stages: Stage[] }) {
  const [held, setHeld] = useState<Ticket>();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const onDragEnd = ({ over }: DragEndEvent) => {
    const t = held;
    setHeld(undefined);
    const stage = over?.id as StageId | undefined;
    if (!t || !stage || t.stage === stage) return;
    patch('tickets', t.id, { stage });
    toast(`${t.title} moved to ${stageOf(stage).name}`, 'Undo', () => patch('tickets', t.id, { stage: t.stage }));
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setHeld(stages.flatMap((s) => s.tickets).find((t) => t.id === active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setHeld(undefined)}
    >
      <div className="board">
        {stages.map((s) => (
          <Column key={s.id} stage={s} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {held && (
          <div className="card lifted">
            <CardFace ticket={held} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
function Column({ stage: s }: { stage: Stage }) {
  const { setNodeRef, isOver } = useDroppable({ id: s.id });
  return (
    <section ref={setNodeRef} className={cx('col', isOver && 'over')} aria-label={s.name}>
      <header>
        <Ring stage={s.id} />
        <b>{s.name}</b>
        <span className="mut">{s.tickets.length || ''}</span>
        <span className="grow" />
        <IconButton icon="plus" size={16} label={`New ticket in ${s.name}`} onClick={() => compose({ kind: 'ticket', stage: s.id })} />
      </header>
      {s.tickets.map((t) => (
        <Card key={t.id} ticket={t} />
      ))}
    </section>
  );
}
const Card = memo(function Card({ ticket: t }: { ticket: Ticket }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: t.id });
  return (
    <div
      ref={setNodeRef}
      className={cx('card', isDragging && 'gone')}
      role="link"
      tabIndex={0}
      {...listeners}
      onKeyDown={(e) => e.key === 'Enter' && go(t.id)}
      onClick={() => go(t.id)}
    >
      <CardFace ticket={t} />
    </div>
  );
});
function CardFace({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  const cover = coverOf(rounds);
  return (
    <>
      {cover && <Picture round={cover} phone={t.phone} />}
      <b>{t.title}</b>
      <Tags ids={t.tags} />
      <span className="foot">
        <span className="mut nw">{t.no}</span>
        {rounds.length > 0 && <span className="mut nw">{plural(rounds.length, 'round')}</span>}
        <span className="grow" />
        {t.tom && (
          <span title={t.tom === 'TOM' ? 'Marked for Tomato' : `In Tomato as ${t.tom}`}>
            <Icon name="tomato" size={20} />
          </span>
        )}
        <Avatar who={t.who} size={22} />
      </span>
    </>
  );
}

const Line = memo(function Line({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  return (
    <button type="button" className="line" {...press(() => go(t.id))}>
      <span className="mut no">{t.no}</span>
      <Picture round={coverOf(rounds)} phone={t.phone} className="mini" />
      <b className="grow">{t.title}</b>
      <Tags ids={t.tags} />
      <span className="rd mut nw">{rounds.length > 0 && plural(rounds.length, 'round')}</span>
      <Avatar who={t.who} size={22} />
    </button>
  );
});
