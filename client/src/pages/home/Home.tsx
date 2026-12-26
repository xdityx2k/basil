// The home screen: what lies behind the window. The dock opens apps over it, and closing one brings you back here.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Widget } from '../../../../shared/model.ts';
import { get, put, useBasil } from '../../data/store.ts';
import { toast } from '../../nav.ts';
import { useFront, useShell } from '../../windows.ts';
import { Corner, cx } from '../../parts/basics.tsx';
import { Dots, Menu, MenuItem } from '../../parts/overlay.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Gallery } from './Gallery.tsx';
import { firstWidgets, GAP, inReadingOrder, place, putAt, rowsOf, SPAN } from './grid.ts';
import { SIZE_NAMES, useKinds, type Kind } from './kinds.tsx';

const SIDE = 24;
const PHONE = 820;
/** How far a press has to travel to become a drag. */
const DRAG = 6;

interface Grid {
  cols: number;
  cell: number;
}
/** As many cells as fit, in a size that shows four rows on most screens. */
function useGrid() {
  const box = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = box.current!;
      if (!width) return;
      if (innerWidth <= PHONE) return setGrid({ cols: 2, cell: (width - 2 * 16 - GAP) / 2 });
      const cell = Math.round(Math.min(172, Math.max(140, (height - 3 * GAP - 14) / 4)));
      setGrid({ cols: Math.max(2, Math.floor((width - 2 * SIDE + GAP) / (cell + GAP))), cell });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return { box, grid };
}

const saveWidgets = (widgets: Widget[]) => put('prefs', { ...get().prefs.find((p) => p.id === 'home'), id: 'home', widgets });

export function Home({ windowed }: { windowed: boolean }) {
  const front = useFront();
  // Behind a window that fills the screen, or any window when there is only room for one, nothing has to move.
  const on = useShell((s) => (windowed ? !s.stack.some((x) => s.wins[x]?.big) : front === 'home'));
  const { box, grid } = useGrid();
  const saved = useBasil((s) => s.prefs.find((p) => p.id === 'home')?.widgets);
  const kinds = useKinds();
  const [adding, setAdding] = useState(false);
  const cols = grid?.cols ?? 7;
  const placed = useMemo(() => {
    const known = (saved ?? firstWidgets(cols)).filter((w) => kinds[w.id]);
    return place(cols === 2 ? inReadingOrder(known) : known, cols);
  }, [saved, cols, kinds]);
  const { shown, held, start } = useDrag(placed, grid);

  const change = (id: string, next: Partial<Widget>) =>
    saveWidgets(
      putAt(
        placed.map((w) => (w.id === id ? { ...w, ...next } : w)),
        id,
        { ...placed.find((w) => w.id === id)!, ...next },
        cols,
      ),
    );
  const remove = (id: string) => {
    saveWidgets(placed.filter((w) => w.id !== id));
    toast(`${kinds[id]!.name} removed`, 'Undo', () => saveWidgets(placed));
  };
  const add = (id: string, size: Widget['size']) => {
    saveWidgets(place([...placed, { id, size, x: 0, y: 0 }], cols));
    toast(`${kinds[id]!.name} is on your home screen`);
  };
  const rows = Math.max(rowsOf(shown), held ? 4 : 0);
  // Columns that aren't used on the right don't push the rest off centre.
  const used = Math.max(1, ...shown.map((w) => w.x + SPAN[w.size].w));
  const length = (n: number) => (grid ? n * grid.cell + (n - 1) * GAP : 0);

  return (
    <section className={cx('homescreen', held && 'placing', !on && 'resting')} inert={!on} aria-label="Desktop">
      <header>
        <button type="button" className="ib add-w" aria-label="Add a widget" title="Add a widget" onClick={() => setAdding(true)}>
          <Symbol name="widgets" />
          <span>Edit widgets</span>
        </button>
        <Corner />
      </header>
      <div className="grid-box" ref={box}>
        {grid && (
          <ul
            className="widgets"
            style={
              {
                width: length(grid.cols),
                translate: `${(length(grid.cols) - length(used)) / 2}px`,
                height: length(rows),
                '--cell': `${grid.cell}px`,
              } as CSSProperties
            }
          >
            {shown.map((w) => (
              <Card
                key={w.id}
                widget={w}
                kind={kinds[w.id]!}
                on={on}
                grid={grid}
                held={held?.id === w.id ? held : undefined}
                onStart={start}
                onChange={(next) => change(w.id, next)}
                onRemove={() => remove(w.id)}
              />
            ))}
          </ul>
        )}
        {grid && !shown.length && (
          <button type="button" className="btn big" onClick={() => setAdding(true)}>
            <Symbol name="plus" />
            Add a widget
          </button>
        )}
      </div>
      {adding && <Gallery kinds={kinds} have={placed.map((w) => w.id)} onAdd={add} onClose={() => setAdding(false)} />}
    </section>
  );
}

interface Held {
  id: string;
  /** Where it is right now, in pixels. */
  left: number;
  top: number;
}
/** Moves widgets with a mouse. A press inside a game or a text box stays there. */
function useDrag(placed: Widget[], grid: Grid | null) {
  const [held, setHeld] = useState<Held>();
  const [plan, setPlan] = useState<Widget[]>();
  const shown = plan ? placed.map((w) => plan.find((p) => p.id === w.id) ?? w) : placed;

  const start = (id: string) => (e: PointerEvent<HTMLLIElement>) => {
    if (!grid || e.pointerType !== 'mouse' || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('input, textarea, .menu, [data-still]')) return;
    const card = e.currentTarget;
    const step = grid.cell + GAP;
    const from = placed.find((w) => w.id === id)!;
    const [x, y] = [e.clientX, e.clientY];
    let next: Widget[] | undefined;
    const move = (m: globalThis.PointerEvent) => {
      const [dx, dy] = [m.clientX - x, m.clientY - y];
      if (!next && Math.hypot(dx, dy) < DRAG) return;
      const [left, top] = [from.x * step + dx, from.y * step + dy];
      const at = { x: Math.round(left / step), y: Math.round(top / step) };
      next = putAt(placed, id, at, grid.cols);
      setHeld({ id, left, top });
      setPlan(next);
    };
    const end = (u: globalThis.PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      setHeld(undefined);
      setPlan(undefined);
      if (!next) return;
      // Letting go after a drag is not a click on whatever was under the pointer.
      const swallow = (c: Event) => c.stopPropagation();
      card.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => card.removeEventListener('click', swallow, true));
      if (u.type === 'pointerup') saveWidgets(next);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  return { shown, held, start };
}

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
interface CardProps {
  widget: Widget;
  kind: Kind;
  on: boolean;
  grid: Grid;
  held?: Held;
  onStart: (id: string) => (e: PointerEvent<HTMLLIElement>) => void;
  onChange: (next: Partial<Widget>) => void;
  onRemove: () => void;
}
function Card({ widget: w, kind, on, grid, held, onStart, onChange, onRemove }: CardProps) {
  const step = grid.cell + GAP;
  const span = SPAN[w.size];
  const [left, top] = held ? [held.left, held.top] : [w.x * step, w.y * step];
  const onKeyDown = (e: KeyboardEvent) => {
    const by = e.altKey && STEPS[e.key];
    if (!by) return;
    e.preventDefault();
    onChange({ x: w.x + by[0], y: w.y + by[1] });
  };
  return (
    <li
      className={cx('widget', `w-${w.id}`, w.size, held && 'held')}
      style={{
        width: span.w * step - GAP,
        height: span.h * step - GAP,
        transform: `translate(${left}px, ${top}px)`,
      }}
      onPointerDown={onStart(w.id)}
      onKeyDown={onKeyDown}
    >
      <article aria-label={kind.name}>
        <kind.Body on={on} size={w.size} />
      </article>
      <Menu className="ib w-more" label={`${kind.name} widget`} end button={<Dots />}>
        {(close) => (
          <ul>
            {kind.sizes.length > 1 &&
              kind.sizes.map((size) => (
                <MenuItem
                  key={size}
                  on={size === w.size}
                  onClick={() => {
                    onChange({ size });
                    close();
                  }}
                >
                  {SIZE_NAMES[size]}
                </MenuItem>
              ))}
            <MenuItem red onClick={onRemove}>
              Remove
            </MenuItem>
          </ul>
        )}
      </Menu>
    </li>
  );
}
