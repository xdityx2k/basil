import { horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { useRef, useState } from 'react';
import { openApp, prepare } from '../where.ts';
import { cx } from './basics.tsx';
import { Icon } from './icons.tsx';
import { useMagnify } from './magnify.ts';
import { Badge, HOW_TO_MOVE, Sortable, SortableTile, useCount, useTiles } from './tiles.tsx';

export function Dock({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const [dragging, setDragging] = useState(false);
  const dock = useRef<HTMLElement>(null);
  const back = useRef<HTMLSpanElement>(null);
  useMagnify(dock, back, dragging);
  return (
    <nav className={cx('dock', dragging && 'dragging')} aria-label="Main" ref={dock}>
      <span className="dock-back" ref={back}>
        <span>
          <i />
        </span>
        <span>
          <i />
        </span>
      </span>
      <ul>
        <Sortable tiles={tiles} move={move} onDragging={setDragging} strategy={horizontalListSortingStrategy}>
          {tiles.map((t, i) => (
            <SortableTile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
              <button
                type="button"
                className="app"
                aria-label={count(t.id) ? `${t.name}, ${count(t.id)} new` : t.name}
                aria-current={on === t.id ? 'page' : undefined}
                aria-description={HOW_TO_MOVE}
                onPointerEnter={() => prepare(t.id)}
                onClick={() => openApp(t.id)}
              >
                <Icon name={t.id} size={80} />
                <Badge n={count(t.id)} />
                <span className="tip" aria-hidden="true">
                  {t.name}
                </span>
              </button>
            </SortableTile>
          ))}
        </Sortable>
      </ul>
    </nav>
  );
}
