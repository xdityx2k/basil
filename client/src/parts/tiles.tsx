// The main screens, in the order each person drags them into. The dock, the sidebar and the phone bar all use this.
import { closestCenter, DndContext, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, type SortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { AreaId } from '../../../shared/model.ts';
import { put, useBasil, useLevel } from '../data/store.ts';
import { go, here } from '../nav.ts';
import { cx } from './basics.tsx';
import type { SymbolName } from './icons.tsx';

interface Tile {
  id: string;
  name: string;
  /** Its picture in the dock. */
  icon: string;
  symbol: SymbolName;
  /** Only shown to people who may see this. */
  area?: AreaId;
}
export const TILES: Tile[] = [
  { id: 'today', name: 'Today', icon: 'today', symbol: 'sun' },
  { id: 'inbox', name: 'Inbox', icon: 'inbox', symbol: 'inbox', area: 'inbox' },
  { id: 'projects', name: 'Projects', icon: 'projects', symbol: 'folder', area: 'tickets' },
  { id: 'tickets', name: 'Tickets', icon: 'tickets', symbol: 'ticket', area: 'tickets' },
  { id: 'reviews', name: 'Reviews', icon: 'reviews', symbol: 'review', area: 'reviews' },
  { id: 'team', name: 'Overview', icon: 'overview', symbol: 'overview', area: 'team' },
  { id: 'notes', name: 'Boards', icon: 'notes', symbol: 'note' },
  { id: 'settings', name: 'Settings', icon: 'settings', symbol: 'gear' },
];

export function useMayOpen() {
  const levels: Partial<Record<AreaId, number>> = {
    inbox: useLevel('inbox'),
    tickets: useLevel('tickets'),
    reviews: useLevel('reviews'),
    team: useLevel('team'),
  };
  return (id: string) => {
    const area = TILES.find((t) => t.id === id)?.area;
    return !area || !!levels[area];
  };
}

/** Each person's own order. A tile added in a later version joins where it belongs: after the one before it. */
export function useTiles() {
  const saved = useBasil((s) => s.prefs.find((p) => p.id === 'dock')?.order);
  const mayOpen = useMayOpen();
  const order = [...(saved ?? [])];
  TILES.forEach((t, i) => {
    if (!order.includes(t.id)) order.splice(order.indexOf(TILES[i - 1]?.id ?? '') + 1, 0, t.id);
  });
  const tiles = order.flatMap((id) => TILES.find((t) => t.id === id && mayOpen(id)) ?? []);
  const move = (id: string, to: number) => {
    const from = tiles.findIndex((t) => t.id === id);
    if (from < 0 || to < 0 || to >= tiles.length || from === to) return;
    put('prefs', { id: 'dock', order: arrayMove(tiles, from, to).map((t) => t.id) });
  };
  return { tiles, move };
}
/** How many things are waiting behind a tile. */
export function useCount() {
  const inbox = useBasil((s) => s.messages.length);
  return (id: string) => (id === 'inbox' ? inbox : 0);
}

/** Pressing a tile opens it at once. If the press turns out to be a drag, you go back to where you were. */
export function useOpenOrDrag() {
  const [dragging, setDragging] = useState(false);
  const before = useRef(here());
  return {
    dragging,
    open(id: string) {
      if (here() !== id) before.current = here();
      go(id);
    },
    onDragging(on: boolean) {
      setDragging(on);
      if (on) go(before.current);
    },
  };
}

interface SortableProps extends ReturnType<typeof useTiles> {
  onDragging?: (on: boolean) => void;
  strategy: SortingStrategy;
  children: ReactNode;
}
export function Sortable({ tiles, move, onDragging, strategy, children }: SortableProps) {
  // A click opens a tile. Moving a few pixels, or holding on a touch screen, picks it up.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    onDragging?.(false);
    if (over)
      move(
        String(active.id),
        tiles.findIndex((t) => t.id === over.id),
      );
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => onDragging?.(true)}
      onDragEnd={onDragEnd}
      onDragCancel={() => onDragging?.(false)}
    >
      <SortableContext items={tiles} strategy={strategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}
export function SortableTile({ id, children, onMove }: { id: string; children: ReactNode; onMove: (step: number) => void }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id,
    transition: { duration: 260, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
  });
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!e.altKey || !step) return;
    e.preventDefault();
    onMove(step);
  };
  return (
    <li
      ref={setNodeRef}
      className={cx(isDragging && 'held')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      onKeyDown={onKeyDown}
    >
      {children}
    </li>
  );
}
export const HOW_TO_MOVE = 'Drag, or press Alt with an arrow key, to move it';
export const Badge = ({ n }: { n: number }) => (n > 0 ? <span className="badge">{n}</span> : null);
