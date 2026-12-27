// The other way to get around: a quiet list at the side, with each project and its tickets one press away.
import { verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { ReactNode } from 'react';
import type { Ticket } from '../../../shared/model.ts';
import { setLook, useLook } from '../data/look.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { ago } from '../data/time.ts';
import { stageSince } from '../data/work.ts';
import { compose, go, nearly, press, search, useRoute } from '../nav.ts';
import { cx, IconButton } from './basics.tsx';
import { Divider } from './Divider.tsx';
import { Icon, Symbol } from './icons.tsx';
import { MeMenu } from './MeMenu.tsx';
import { HOW_TO_MOVE, Sortable, SortableTile, useCount, useTiles } from './tiles.tsx';

const IN_PROJECT = 5;
const RECENT = 8;

export function Sidebar({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const { slim } = useLook();
  const mayAsk = useLevel('tickets') > 0;
  return (
    <nav className={cx('sidebar', slim && 'slim')} aria-label="Main">
      {!slim && <Divider of="sidebar" label="the sidebar" />}
      <header>
        {!slim && <Icon name="basil" size={28} />}
        <IconButton icon="sidebar" label={slim ? 'Open the sidebar' : 'Close the sidebar'} onClick={() => setLook({ slim: !slim })} />
      </header>
      <ul>
        <li>
          <button type="button" className="sn" title="New" onClick={() => compose()}>
            <Symbol name="edit" />
            <span className="grow">New</span>
            <kbd>C</kbd>
          </button>
        </li>
        <li>
          <button type="button" className="sn" title="Search" onClick={search}>
            <Symbol name="search" />
            <span className="grow">Search</span>
            <kbd>⌘K</kbd>
          </button>
        </li>
        <Sortable tiles={tiles} move={move} strategy={verticalListSortingStrategy}>
          {tiles.map((t, i) => (
            <SortableTile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
              <button
                type="button"
                className={cx('sn', on === t.id && 'on')}
                title={slim ? t.name : undefined}
                aria-current={on === t.id ? 'page' : undefined}
                aria-description={HOW_TO_MOVE}
                {...nearly(t.id)}
                {...press(() => go(t.id))}
              >
                <Symbol name={t.symbol} />
                <span className="grow">{t.name}</span>
                {count(t.id) > 0 && <span className="n">{count(t.id)}</span>}
              </button>
            </SortableTile>
          ))}
        </Sortable>
      </ul>
      {!slim && mayAsk ? <Work /> : <span className="grow" />}
      <MeMenu up />
    </nav>
  );
}

/** Projects as folders, and the tickets that are in none. */
function Work() {
  const { page, rest } = useRoute();
  const projects = useBasil((s) => s.projects).filter((p) => !p.done);
  const tickets = useBasil((s) => s.tickets)
    .filter((t) => t.stage !== 'done')
    .sort((a, b) => (stageSince(a) < stageSince(b) ? 1 : -1));
  const { shut } = useLook();
  const mayMake = useLevel('tickets') === 2;
  const flip = (id: string) => setLook({ shut: shut.includes(id) ? shut.filter((x) => x !== id) : [...shut, id] });
  const isOpen = (id: string) => !shut.includes(id);
  const loose = tickets.filter((t) => !projects.some((p) => p.id === t.project));
  const row = (t: Ticket) => (
    <li key={t.id}>
      <button type="button" className={cx('sn', page === t.id && 'on')} {...nearly(t.id)} {...press(() => go(t.id))}>
        <span className="one grow">{t.title}</span>
        <time>{ago(stageSince(t))}</time>
      </button>
    </li>
  );
  return (
    <div className="scr folders">
      <Part
        title="Projects"
        open={isOpen('projects')}
        onFlip={() => flip('projects')}
        onNew={mayMake ? () => compose({ kind: 'project' }) : undefined}
      >
        {projects.map((p) => (
          <section key={p.id}>
            <div className={cx('folder', page === 'projects' && rest === p.id && 'on')}>
              <button type="button" className="sn" aria-expanded={isOpen(p.id)} onClick={() => flip(p.id)}>
                <span className={`tinted c${p.c}`}>
                  <Symbol name="folder" />
                </span>
                <span className="one">{p.name}</span>
              </button>
              {mayMake && (
                <IconButton
                  icon="edit"
                  size={15}
                  label={`New ticket in ${p.name}`}
                  onClick={() => compose({ kind: 'ticket', project: p.id })}
                />
              )}
              <IconButton icon="right" size={15} label={`Open ${p.name}`} onClick={() => go(`projects/${p.id}`)} />
            </div>
            <Fold open={isOpen(p.id)}>
              {tickets
                .filter((t) => t.project === p.id)
                .slice(0, IN_PROJECT)
                .map(row)}
            </Fold>
          </section>
        ))}
      </Part>
      {loose.length > 0 && (
        <Part title="Tickets" open={isOpen('loose')} onFlip={() => flip('loose')} onNew={() => compose({ kind: 'ticket' })}>
          <ul>{loose.slice(0, RECENT).map(row)}</ul>
        </Part>
      )}
    </div>
  );
}
interface PartProps {
  title: string;
  open: boolean;
  onFlip: () => void;
  onNew?: () => void;
  children: ReactNode;
}
const Part = ({ title, open, onFlip, onNew, children }: PartProps) => (
  <section className="part">
    <h3>
      <button type="button" aria-expanded={open} onClick={onFlip}>
        {title}
        <Symbol name="next" size={12} />
      </button>
      {onNew && <IconButton icon="plus" size={15} label={`New in ${title}`} onClick={onNew} />}
    </h3>
    {open && children}
  </section>
);
const Fold = ({ open, children }: { open: boolean; children: ReactNode[] }) => (
  <div className={cx('fold', open && 'open')}>
    <ul inert={!open}>{children.length ? children : <li className="mut none-yet">Nothing open</li>}</ul>
  </div>
);
