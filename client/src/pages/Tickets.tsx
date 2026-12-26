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
import { memo, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { STAGES, stageOf, TEAMS, type StageId, type TeamId, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { coverOf, isWaiting, moveTicket, useRounds } from '../data/work.ts';
import { compose, go, press, toast } from '../nav.ts';
import { Avatar, Bar, cx, IconButton, Picture, Ring, Segments, Tag, Tags, TeamName } from '../parts/basics.tsx';
import { Icon, Symbol } from '../parts/icons.tsx';
import { Menu, MenuItem } from '../parts/overlay.tsx';
import { Due, PickedUpWord } from '../parts/PickedUp.tsx';

interface View {
  view: 'board' | 'list';
  tag: string;
  who: string;
  from: TeamId | '';
  /** Only the ones nobody has picked up. */
  waiting: boolean;
}
/** Kept while Basil is open, so coming back shows the same view. */
const useView = create<View>()(() => ({ view: 'board', tag: '', who: '', from: '', waiting: false }));
export function showWaiting() {
  useView.setState({ tag: '', who: '', from: '', waiting: true });
  go('tickets');
}

export function Tickets() {
  const { view, tag, who, from, waiting } = useView();
  const person = usePerson();
  const all = useBasil((s) => s.tickets);
  const shown = all
    .filter(
      (t) =>
        (!tag || t.tags?.includes(tag)) &&
        (!who || person(t.who).id === who) &&
        (!from || (t.from ?? 'design') === from) &&
        (!waiting || isWaiting(t)),
    )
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
  const { tag, who, from, waiting } = useView();
  const tags = useBasil((s) => s.tags);
  const people = useBasil((s) => s.people);
  const person = usePerson();
  const active = tags.find((t) => t.id === tag);
  const set = useView.setState;
  return (
    <>
      {waiting && (
        <Chosen name="Not picked up" onRemove={() => set({ waiting: false })}>
          Not picked up
        </Chosen>
      )}
      {from && (
        <Chosen name={from} onRemove={() => set({ from: '' })}>
          <TeamName id={from} />
        </Chosen>
      )}
      {who && (
        <Chosen name={person(who).name} onRemove={() => set({ who: '' })}>
          <Avatar who={who} size={20} />
          {person(who).first}
        </Chosen>
      )}
      {active && (
        <Chosen name={active.name} onRemove={() => set({ tag: '' })}>
          <Tag tag={active} />
        </Chosen>
      )}
      <Menu className="ib" label="Filter" end button={<Symbol name="filter" />}>
        {(close) => {
          const pick = (change: Partial<View>) => () => {
            set(change);
            close();
          };
          return (
            <div className="scr">
              <ul>
                <MenuItem on={waiting} onClick={pick({ waiting: !waiting })}>
                  <Avatar who="" size={22} />
                  Not picked up
                </MenuItem>
              </ul>
              <h3>Designer</h3>
              <ul>
                {people.map((p) => (
                  <MenuItem key={p.id} on={p.id === who} onClick={pick({ who: p.id === who ? '' : p.id })}>
                    <Avatar who={p.id} size={22} />
                    {person(p.id).name}
                  </MenuItem>
                ))}
              </ul>
              <h3>Asked by</h3>
              <ul>
                {TEAMS.map((t) => (
                  <MenuItem key={t.id} on={t.id === from} onClick={pick({ from: t.id === from ? '' : t.id })}>
                    <TeamName id={t.id} />
                  </MenuItem>
                ))}
              </ul>
              {tags.length > 0 && <h3>Tag</h3>}
              <ul>
                {tags.map((t) => (
                  <MenuItem key={t.id} on={t.id === tag} onClick={pick({ tag: t.id === tag ? '' : t.id })}>
                    <Tag tag={t} />
                  </MenuItem>
                ))}
              </ul>
            </div>
          );
        }}
      </Menu>
    </>
  );
}
const Chosen = ({ name, onRemove, children }: { name: string; onRemove: () => void; children: ReactNode }) => (
  <button type="button" className="chip" aria-label={`Stop showing only ${name}`} onClick={onRemove}>
    {children}
    <Symbol name="x" size={13} />
  </button>
);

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
    const undo = moveTicket(t, stage);
    const picked = isWaiting(t) && stage !== 'done' ? ', and picked up' : '';
    toast(`${t.title} moved to ${stageOf(stage).name}${picked}`, 'Undo', undo);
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
  const isDesigner = useLevel('tickets') === 2;
  return (
    <section ref={setNodeRef} className={cx('col', isOver && 'over')} aria-label={s.name}>
      <header>
        <Ring stage={s.id} />
        <b>{s.name}</b>
        <span className="mut">{s.tickets.length || ''}</span>
        <span className="grow" />
        {isDesigner && (
          <IconButton icon="plus" size={16} label={`New ticket in ${s.name}`} onClick={() => compose({ kind: 'ticket', stage: s.id })} />
        )}
      </header>
      {s.tickets.map((t) => (
        <Card key={t.id} ticket={t} fixed={!isDesigner} />
      ))}
    </section>
  );
}
const Card = memo(function Card({ ticket: t, fixed }: { ticket: Ticket; fixed: boolean }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: t.id, disabled: fixed });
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
  const cover = coverOf(useRounds(t.id));
  const fromOutside = t.from && t.from !== 'design';
  return (
    <>
      {cover && <Picture round={cover} phone={t.phone} />}
      <b>{t.title}</b>
      {(fromOutside || t.due) && t.stage !== 'done' && (
        <span className="ask">
          {fromOutside && <TeamName id={t.from} />}
          <Due ticket={t} />
        </span>
      )}
      <Tags ids={t.tags} />
      <span className="foot">
        <span className="mut nw">{t.no}</span>
        <PickedUpWord ticket={t} />
        <span className="grow" />
        {t.tom && (
          <span title={t.tom === 'TOM' ? 'Marked for Tomato' : `In Tomato as ${t.tom}`}>
            <Icon name="tomato" size={20} />
          </span>
        )}
        <Avatar who={isWaiting(t) ? '' : t.who} size={22} />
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
      <Due ticket={t} />
      <span className="by">
        <TeamName id={t.from} />
      </span>
      <span className="rd">
        <PickedUpWord ticket={t} />
      </span>
      <Avatar who={isWaiting(t) ? '' : t.who} size={22} />
    </button>
  );
});
