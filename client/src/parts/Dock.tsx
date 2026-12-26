// The dock on a computer, and the bottom bar with its "More" screen on a phone. Both follow the order each person drags the tiles into.
import { closestCenter, DndContext, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, horizontalListSortingStrategy, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { put, useBasil } from '../data/store.ts';
import { compose, go, here, press, search } from '../nav.ts';
import { cx } from './basics.tsx';
import { Icon, Symbol } from './icons.tsx';

export const TILES = [
  { id: 'today', name: 'Today' },
  { id: 'inbox', name: 'Inbox' },
  { id: 'tickets', name: 'Tickets' },
  { id: 'reviews', name: 'Reviews' },
  { id: 'notes', name: 'Notes' },
  { id: 'settings', name: 'Settings' },
];
const ON_PHONE = 4;

/** Each person's own order. A tile added in a later version simply joins the end. */
function useTiles() {
  const order = useBasil((s) => s.prefs.find((p) => p.id === 'dock')?.order);
  const ids = [...new Set([...(order ?? []), ...TILES.map((t) => t.id)])];
  const tiles = ids.flatMap((id) => TILES.find((t) => t.id === id) ?? []);
  const move = (id: string, to: number) => {
    const from = tiles.findIndex((t) => t.id === id);
    if (from < 0 || to < 0 || to >= tiles.length || from === to) return;
    put('prefs', { id: 'dock', order: arrayMove(tiles, from, to).map((t) => t.id) });
  };
  return { tiles, move };
}

function Sortable({
  tiles,
  move,
  onDragging,
  strategy,
  children,
}: ReturnType<typeof useTiles> & { onDragging?: (on: boolean) => void; strategy: typeof rectSortingStrategy; children: ReactNode }) {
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
function Tile({ id, children, onMove }: { id: string; children: ReactNode; onMove: (step: number) => void }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id,
    transition: { duration: 140, easing: 'ease-out' },
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey || !/^Arrow(Left|Right)$/.test(e.key)) return;
    e.preventDefault();
    onMove(e.key === 'ArrowLeft' ? -1 : 1);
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
const Badge = ({ n }: { n: number }) => (n > 0 ? <span className="badge">{n}</span> : null);
const useCount = () => {
  const inbox = useBasil((s) => s.messages.length);
  return (id: string) => (id === 'inbox' ? inbox : 0);
};

export function Dock({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const [dragging, setDragging] = useState(false);
  // Pressing a tile opens it at once. If the press turns out to be a drag, you stay where you were.
  const before = useRef(here());
  const onDragging = (on: boolean) => {
    setDragging(on);
    if (on) go(before.current);
  };
  return (
    <nav className={cx('dock', dragging && 'dragging')} aria-label="Main">
      <button type="button" className="app" aria-label="New" aria-keyshortcuts="c" onClick={() => compose()}>
        <span className="glyph">
          <Symbol name="plus" size={25} weight={2} />
        </span>
        <span className="tip">
          New <kbd>C</kbd>
        </span>
      </button>
      <button type="button" className="app" aria-label="Search" aria-keyshortcuts="Meta+K" onClick={search}>
        <span className="glyph">
          <Symbol name="search" size={23} weight={2} />
        </span>
        <span className="tip">
          Search <kbd>⌘K</kbd>
        </span>
      </button>
      <i />
      <ul>
        <Sortable tiles={tiles} move={move} onDragging={onDragging} strategy={horizontalListSortingStrategy}>
          {tiles.map((t, i) => (
            <Tile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
              <button
                type="button"
                className={cx('app', on === t.id && 'on')}
                aria-label={count(t.id) ? `${t.name}, ${count(t.id)} new` : t.name}
                aria-current={on === t.id ? 'page' : undefined}
                aria-description="Drag, or press Alt with an arrow key, to move it"
                {...press(() => {
                  if (here() !== t.id) before.current = here();
                  go(t.id);
                })}
              >
                <Icon name={t.id} size={54} />
                <Badge n={count(t.id)} />
                <span className="tip">{t.name}</span>
              </button>
            </Tile>
          ))}
        </Sortable>
      </ul>
    </nav>
  );
}

export function PhoneBar({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const [open, setOpen] = useState(false);
  const first = tiles.slice(0, ON_PHONE);
  const rest = tiles.slice(ON_PHONE);
  const pick = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  return (
    <>
      {open && (
        <div className="home" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <p>Hold a tile to move it. The first four stay in the bar.</p>
          <ul>
            <Sortable tiles={tiles} move={move} strategy={rectSortingStrategy}>
              {tiles.map((t, i) => (
                <Tile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
                  <button type="button" onClick={pick(() => go(t.id))}>
                    <Icon name={t.id} size={62} />
                    <Badge n={count(t.id)} />
                    {t.name}
                  </button>
                </Tile>
              ))}
            </Sortable>
            <li>
              <button type="button" onClick={pick(search)}>
                <span className="glyph">
                  <Symbol name="search" size={27} weight={2} />
                </span>
                Search
              </button>
            </li>
            <li>
              <button type="button" onClick={pick(() => compose())}>
                <span className="glyph">
                  <Symbol name="plus" size={29} weight={2} />
                </span>
                New
              </button>
            </li>
          </ul>
        </div>
      )}
      <nav className="tabs" aria-label="Main">
        {first.map((t) => (
          <button
            type="button"
            key={t.id}
            className={cx(on === t.id && !open && 'on')}
            aria-current={on === t.id ? 'page' : undefined}
            {...press(pick(() => go(t.id)))}
          >
            <Icon name={t.id} size={34} />
            {t.name}
            <Badge n={count(t.id)} />
          </button>
        ))}
        <button
          type="button"
          className={cx((open || rest.some((t) => t.id === on)) && 'on')}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="quad">
            {rest.map((t) => (
              <Icon key={t.id} name={t.id} size={15} />
            ))}
          </span>
          More
          <Badge n={rest.reduce((n, t) => n + count(t.id), 0)} />
        </button>
      </nav>
    </>
  );
}
