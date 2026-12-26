import { verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useBasil } from '../data/store.ts';
import { isActive } from '../data/work.ts';
import { compose, go, press, search } from '../nav.ts';
import { cx, IconButton, Ring } from './basics.tsx';
import { Icon, Symbol } from './icons.tsx';
import { MeMenu } from './MeMenu.tsx';
import { HOW_TO_MOVE, Sortable, SortableTile, useCount, useOpenOrDrag, useTiles } from './tiles.tsx';

const YOURS = 6;

export function Sidebar({ on, page }: { on: string; page: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const { dragging, open, onDragging } = useOpenOrDrag();
  const me = useBasil((s) => s.me);
  const yours = useBasil((s) => s.tickets).filter((t) => t.who === me && isActive(t));
  return (
    <nav className={cx('sidebar', dragging && 'dragging')} aria-label="Main">
      <header>
        <Icon name="basil" size={26} />
        <b className="grow">Basil</b>
        <IconButton icon="search" label="Search" onClick={search} />
        <IconButton icon="edit" label="New" onClick={() => compose()} />
      </header>
      <ul>
        <Sortable tiles={tiles} move={move} onDragging={onDragging} strategy={verticalListSortingStrategy}>
          {tiles.map((t, i) => (
            <SortableTile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
              <button
                type="button"
                className={cx('sn', on === t.id && 'on')}
                aria-current={on === t.id ? 'page' : undefined}
                aria-description={HOW_TO_MOVE}
                {...press(() => open(t.id))}
              >
                <Symbol name={t.symbol} />
                <span className="grow">{t.name}</span>
                {count(t.id) > 0 && <span className="mut">{count(t.id)}</span>}
              </button>
            </SortableTile>
          ))}
        </Sortable>
      </ul>
      {yours.length > 0 && (
        <>
          <h3>You’re working on</h3>
          <ul>
            {yours.slice(0, YOURS).map((t) => (
              <li key={t.id}>
                <button type="button" className={cx('sn', page === t.id && 'on')} {...press(() => go(t.id))}>
                  <Ring stage={t.stage} />
                  <span className="one">{t.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <span className="grow" />
      <MeMenu up />
    </nav>
  );
}
