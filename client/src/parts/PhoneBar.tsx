import { rectSortingStrategy } from '@dnd-kit/sortable';
import { useState } from 'react';
import { compose, go, press, search } from '../nav.ts';
import { cx } from './basics.tsx';
import { Icon, Symbol } from './icons.tsx';
import { Badge, Sortable, SortableTile, useCount, useTiles } from './tiles.tsx';

const IN_BAR = 4;

/** The bar at the bottom of a phone, with the rest of the tiles behind More. */
export function PhoneBar({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const [open, setOpen] = useState(false);
  const rest = tiles.slice(IN_BAR);
  const pick = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  return (
    <>
      {open && (
        <div className="launcher" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <p>Hold a tile to move it. The first four stay in the bar.</p>
          <ul>
            <Sortable tiles={tiles} move={move} strategy={rectSortingStrategy}>
              {tiles.map((t, i) => (
                <SortableTile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
                  <button type="button" onClick={pick(() => go(t.id))}>
                    <Icon name={t.icon} size={62} />
                    <Badge n={count(t.id)} />
                    {t.name}
                  </button>
                </SortableTile>
              ))}
            </Sortable>
          </ul>
          <div className="row">
            <button type="button" className="btn big grow" onClick={pick(search)}>
              <Symbol name="search" />
              Search
            </button>
            <button type="button" className="btn big grow" onClick={pick(() => compose())}>
              <Symbol name="plus" />
              New
            </button>
          </div>
        </div>
      )}
      <nav className="tabs" aria-label="Main">
        {tiles.slice(0, IN_BAR).map((t) => (
          <button
            type="button"
            key={t.id}
            className={cx(on === t.id && !open && 'on')}
            aria-current={on === t.id ? 'page' : undefined}
            {...press(pick(() => go(t.id)))}
          >
            <Icon name={t.icon} size={34} />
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
              <Icon key={t.id} name={t.icon} size={15} />
            ))}
          </span>
          More
          <Badge n={rest.reduce((n, t) => n + count(t.id), 0)} />
        </button>
      </nav>
    </>
  );
}
