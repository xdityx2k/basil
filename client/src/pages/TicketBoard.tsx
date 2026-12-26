// Tickets as cards in a column for each stage.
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
import { STAGES, stageOf, type StageId, type Ticket } from '../../../shared/model.ts';
import { useLevel } from '../data/store.ts';
import { coverOf, isWaiting, moveTicket, useGoing, useProject, useRounds } from '../data/work.ts';
import { compose, go, toast } from '../nav.ts';
import { Avatar, Cycles, cx, HealthMark, IconButton, Picture, ProjectMark, Ring, Tags, TeamName } from '../parts/basics.tsx';
import { Icon } from '../parts/icons.tsx';
import { Due, PickedUpWord } from '../parts/PickedUp.tsx';

type Stage = (typeof STAGES)[number] & { tickets: Ticket[] };
/** `sprint` is where a ticket made from a column goes. */
export function TicketBoard({ stages, sprint }: { stages: Stage[]; sprint: string }) {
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
          <Column key={s.id} stage={s} sprint={sprint} />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 200, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' }}>
        {held && (
          <div className="card lifted">
            <CardFace ticket={held} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
function Column({ stage: s, sprint }: { stage: Stage; sprint: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: s.id });
  const isDesigner = useLevel('tickets') === 2;
  return (
    <section ref={setNodeRef} className={cx('col', `in-${STAGES.indexOf(stageOf(s.id))}`, isOver && 'over')} aria-label={s.name}>
      <header>
        <Ring stage={s.id} />
        <b>{s.name}</b>
        <span className="mut n">{s.tickets.length || ''}</span>
        <span className="grow" />
        {isDesigner && (
          <IconButton
            icon="plus"
            size={16}
            label={`New ticket in ${s.name}`}
            onClick={() => compose({ kind: 'ticket', stage: s.id, sprint })}
          />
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
  const rounds = useRounds(t.id);
  const project = useProject(t.project);
  const going = useGoing()(t);
  const cover = coverOf(rounds);
  const fromOutside = t.from && t.from !== 'design';
  const open = t.stage !== 'done';
  return (
    <>
      <span className="top">
        {project && <ProjectMark project={project} />}
        <span className="one grow">{project?.name ?? t.no}</span>
        {t.tom && (
          <span title={t.tom === 'TOM' ? 'Marked for Tomato' : `In Tomato as ${t.tom}`}>
            <Icon name="tomato" size={18} />
          </span>
        )}
      </span>
      <b>{t.title}</b>
      {cover && <Picture round={cover} phone={t.phone} />}
      {(rounds.length > 0 || (open && (going || t.due))) && (
        <span className="state">
          <Cycles rounds={rounds} />
          {open && going && <HealthMark health={going.health} />}
          <Due ticket={t} />
        </span>
      )}
      {(fromOutside || !!t.tags?.length) && (
        <span className="ask">
          {fromOutside && <TeamName id={t.from} />}
          <Tags ids={t.tags} />
        </span>
      )}
      <span className="foot">
        <Avatar who={isWaiting(t) ? '' : t.who} size={22} />
        <PickedUpWord ticket={t} />
        <span className="grow" />
        {project && <span className="mut nw">{t.no}</span>}
      </span>
    </>
  );
}
