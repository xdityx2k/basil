import { horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { useState } from 'react';
import { openApp, prepare } from '../where.ts';
import { cx } from './basics.tsx';
import { Icon } from './icons.tsx';
import { Badge, HOW_TO_MOVE, Sortable, SortableTile, useCount, useTiles } from './tiles.tsx';

export function Dock({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const [dragging, setDragging] = useState(false);
  return (
    <nav className={cx('dock', dragging && 'dragging')} aria-label="Main">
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
                <Icon name={t.id} size={56} />
                <Badge n={count(t.id)} />
              </button>
              <span className="tip" aria-hidden="true">
                {t.name}
              </span>
            </SortableTile>
          ))}
        </Sortable>
      </ul>
    </nav>
  );
}
