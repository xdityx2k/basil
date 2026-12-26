import { horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { press } from '../nav.ts';
import { cx } from './basics.tsx';
import { Icon } from './icons.tsx';
import { Badge, HOW_TO_MOVE, Sortable, SortableTile, useCount, useOpenOrDrag, useTiles } from './tiles.tsx';

export function Dock({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const { dragging, open, onDragging } = useOpenOrDrag();
  return (
    <nav className={cx('dock', dragging && 'dragging')} aria-label="Main">
      <ul>
        <Sortable tiles={tiles} move={move} onDragging={onDragging} strategy={horizontalListSortingStrategy}>
          {tiles.map((t, i) => (
            <SortableTile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
              <button
                type="button"
                className={cx('app', on === t.id && 'on')}
                aria-label={count(t.id) ? `${t.name}, ${count(t.id)} new` : t.name}
                aria-current={on === t.id ? 'page' : undefined}
                aria-description={HOW_TO_MOVE}
                {...press(() => open(t.id))}
              >
                <Icon name={t.id} size={54} />
                <Badge n={count(t.id)} />
                <span className="tip">{t.name}</span>
              </button>
            </SortableTile>
          ))}
        </Sortable>
      </ul>
    </nav>
  );
}
