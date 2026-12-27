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
import { coverOf, isWaiting, moveTicket, useProject, useRounds } from '../data/work.ts';
import { compose, go, nearly, toast } from '../nav.ts';
import { Avatar, cx, IconButton, Picture, ProjectMark, Ring } from '../parts/basics.tsx';
import { Cycles } from '../parts/Cycles.tsx';
import { Divider } from '../parts/Divider.tsx';
import { Due } from '../parts/Due.tsx';
import { letGoOn } from '../parts/letGo.ts';

type Stage = (typeof STAGES)[number] & { tickets: Ticket[] };
/** `project` is where a ticket made from a column goes. */
export function TicketBoard({ stages, project }: { stages: Stage[]; project: string }) {
  const [held, setHeld] = useState<Ticket>();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    const t = held;
    setHeld(undefined);
    const stage = letGoOn(e) as StageId | undefined;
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
        {stages.map((s, i) => (
          <Column key={s.id} stage={s} project={project} nth={i + 1} />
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
function Column({ stage: s, project, nth }: { stage: Stage; project: string; nth: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: s.id });
  const isDesigner = useLevel('tickets') === 2;
  return (
    <section
      ref={setNodeRef}
      className={cx('col', `in-${STAGES.indexOf(stageOf(s.id))}`, isOver && 'over')}
      aria-label={s.name}
      data-drop={s.id}
    >
      <Divider of="column" nth={nth} label="the columns" />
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
            onClick={() => compose({ kind: 'ticket', stage: s.id, project })}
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
      {...nearly(t.id)}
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
  const project = useProject(t.project);
  return (
    <>
      {cover && <Picture round={cover} phone={t.phone} />}
      <b>{t.title}</b>
      <Cycles ticket={t.id} />
      <span className="foot">
        {project ? (
          <>
            <ProjectMark project={project} />
            <span className="mut one grow">{!isWaiting(t) && project.name}</span>
          </>
        ) : (
          <span className="mut grow">{t.no}</span>
        )}
        <Due ticket={t} />
        {isWaiting(t) ? <span className="np">Not picked up</span> : <Avatar who={t.who} size={22} />}
      </span>
    </>
  );
}
