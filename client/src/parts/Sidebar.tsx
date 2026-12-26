// The other way to get around: everything as a list, with each project and its tickets one press away.
import { verticalListSortingStrategy } from '@dnd-kit/sortable';
import { setLook, useLook } from '../data/look.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { ago } from '../data/time.ts';
import { stageSince } from '../data/work.ts';
import { compose, go, press, search } from '../nav.ts';
import { cx, IconButton, ProjectMark } from './basics.tsx';
import { Icon, Symbol } from './icons.tsx';
import { MeMenu } from './MeMenu.tsx';
import { HOW_TO_MOVE, Sortable, SortableTile, useCount, useOpenOrDrag, useTiles } from './tiles.tsx';

const SHOWN = 5;

export function Sidebar({ on, page }: { on: string; page: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const { slim } = useLook();
  const mayAsk = useLevel('tickets') > 0;
  const { dragging, open, onDragging } = useOpenOrDrag();
  return (
    <nav className={cx('sidebar', dragging && 'dragging', slim && 'slim')} aria-label="Main">
      <header>
        {!slim && (
          <>
            <Icon name="basil" size={26} />
            <b className="grow">Basil</b>
          </>
        )}
        <IconButton icon="sidebar" label={slim ? 'Open the sidebar' : 'Close the sidebar'} onClick={() => setLook({ slim: !slim })} />
      </header>
      <ul>
        <li>
          <button type="button" className="sn" title="New" onClick={() => compose()}>
            <Symbol name="edit" />
            <span className="grow">{mayAsk ? 'New ticket' : 'New'}</span>
          </button>
        </li>
        <li>
          <button type="button" className="sn" title="Search" onClick={search}>
            <Symbol name="search" />
            <span className="grow">Search</span>
            <kbd>⌘K</kbd>
          </button>
        </li>
        <Sortable tiles={tiles} move={move} onDragging={onDragging} strategy={verticalListSortingStrategy}>
          {tiles.map((t, i) => (
            <SortableTile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
              <button
                type="button"
                className={cx('sn', on === t.id && 'on')}
                title={slim ? t.name : undefined}
                aria-current={on === t.id ? 'page' : undefined}
                aria-description={HOW_TO_MOVE}
                {...press(() => open(t.id))}
              >
                <Symbol name={t.symbol} />
                <span className="grow">{t.name}</span>
                {count(t.id) > 0 && <span className="mut n">{count(t.id)}</span>}
              </button>
            </SortableTile>
          ))}
        </Sortable>
      </ul>
      {!slim && mayAsk && <Projects page={page} />}
      <span className="grow" />
      <MeMenu up />
    </nav>
  );
}

function Projects({ page }: { page: string }) {
  const projects = useBasil((s) => s.projects);
  const tickets = useBasil((s) => s.tickets);
  const { shut } = useLook();
  const flip = (id: string) => setLook({ shut: shut.includes(id) ? shut.filter((x) => x !== id) : [...shut, id] });
  return (
    <div className="scr folders">
      <h3>Projects</h3>
      {projects
        .filter((p) => !p.done)
        .map((p) => {
          const own = tickets
            .filter((t) => t.project === p.id && t.stage !== 'done')
            .sort((a, b) => (stageSince(a) < stageSince(b) ? 1 : -1));
          const isOpen = !shut.includes(p.id);
          return (
            <section key={p.id}>
              <div className="folder">
                <button type="button" className="sn" aria-expanded={isOpen} onClick={() => flip(p.id)}>
                  <ProjectMark project={p} />
                  <span className="one">{p.name}</span>
                  <Symbol name="next" size={13} />
                </button>
                <IconButton icon="right" size={15} label={`Open ${p.name}`} onClick={() => go(`projects/${p.id}`)} />
              </div>
              <div className={cx('fold', isOpen && 'open')}>
                <ul inert={!isOpen}>
                  {own.slice(0, SHOWN).map((t) => (
                    <li key={t.id}>
                      <button type="button" className={cx('sn', page === t.id && 'on')} {...press(() => go(t.id))}>
                        <span className="one grow">{t.title}</span>
                        <time className="mut">{ago(stageSince(t))}</time>
                      </button>
                    </li>
                  ))}
                  {!own.length && <li className="mut none-yet">Nothing open</li>}
                </ul>
              </div>
            </section>
          );
        })}
    </div>
  );
}
