import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { pageText, useBoards } from '../data/board.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { statusOf, useDecisions } from '../data/work.ts';
import { closeOverlay, compose, go, type Kind } from '../nav.ts';
import { cx, ProjectMark, Ring } from './basics.tsx';
import { Icon, Symbol, type SymbolName } from './icons.tsx';
import { Sheet } from './overlay.tsx';
import { TILES, useMayOpen } from './tiles.tsx';

interface Row {
  key: string;
  mark: ReactNode;
  name: string;
  detail?: string;
  /** The heading it stands under. */
  under: string;
  run: () => void;
}
/** From each kind of thing. */
const MOST = 4;
const RECENT = 6;
const symbol = (name: SymbolName) => <Symbol name={name} size={19} />;

function useResults(query: string): Row[] {
  const { tickets, projects, notes, mynotes, items, myitems, tasks } = useBasil();
  const shared = useBoards();
  const decisions = useDecisions();
  const mayOpen = useMayOpen();
  const mayAsk = useLevel('tickets') > 0;
  const typed = query.trim();
  const q = typed.toLowerCase();
  const has = (...v: (string | undefined)[]) => v.join(' ').toLowerCase().includes(q);
  const ticketRows = tickets
    .filter((t) => has(t.title, t.no))
    .toSorted((a, b) => (a.at < b.at ? 1 : -1))
    .map((t) => ({
      key: t.id,
      under: q ? 'Tickets' : 'Recent',
      mark: <Ring stage={statusOf(t)} size={17} />,
      name: t.title,
      detail: t.no,
      run: () => go(t.id),
    }));
  if (!q) return ticketRows.slice(0, RECENT);

  const boards: Row[] = shared
    .filter((b) => has(b.board.name))
    .map(({ board }) => ({ key: board.id, under: 'Boards', mark: symbol('note'), name: board.name, run: () => go(`notes/${board.id}`) }));
  const groups: Row[][] = [
    TILES.filter((t) => has(t.name) && mayOpen(t.id)).map((t) => ({
      key: t.id,
      under: 'Go to',
      mark: <Icon name={t.id} size={24} />,
      name: t.name,
      run: () => go(t.id),
    })),
    projects
      .filter((p) => has(p.name))
      .map((p) => ({ key: p.id, under: 'Projects', mark: <ProjectMark project={p} />, name: p.name, run: () => go(`projects/${p.id}`) })),
    ticketRows,
    tasks
      .filter((t) => !t.done && has(t.text))
      .map((t) => ({ key: t.id, under: 'My tasks', mark: symbol('todo'), name: t.text, run: () => go('inbox') })),
    [
      ...boards,
      ...[...mynotes, ...notes]
        .filter((n) => has(n.title, pageText(n)))
        .map((n) => ({
          key: n.id,
          under: 'Boards',
          mark: symbol('page'),
          name: n.title || 'New page',
          detail: 'Page',
          run: () => go(`notes/${n.id}`),
        })),
      ...[...myitems, ...items]
        .filter((i) => i.text && has(i.text))
        .map((i) => ({
          key: i.id,
          under: 'Boards',
          mark: symbol('note'),
          name: i.text!,
          detail: 'Post-it',
          run: () => go(`notes/${i.id}`),
        })),
    ],
    decisions
      .filter((d) => has(d.round.dec, d.round.why))
      .map((d) => ({
        key: d.round.id,
        under: 'Decisions',
        mark: symbol('review'),
        name: d.round.dec!,
        detail: d.ticket.title,
        run: () => go(`${d.ticket.id}~${d.n}`),
      })),
  ];
  const make = (kind: Kind, name: string): Row => ({
    key: `new-${kind}`,
    under: 'Make',
    mark: symbol('plus'),
    name: `${name}: ${typed}`,
    run: () => compose({ kind, title: typed }),
  });
  return [...groups.flatMap((g) => g.slice(0, MOST)), ...(mayAsk ? [make('ticket', 'New ticket')] : []), make('task', 'New task')];
}

export function Search() {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const rows = useResults(query);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current!.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  const run = (r?: Row) => {
    if (!r) return;
    closeOverlay();
    r.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step && e.key !== 'Enter') return;
    e.preventDefault();
    if (step) setAt((at + step + rows.length) % rows.length);
    else run(rows[at]);
  };
  return (
    <Sheet label="Search" className="pal" onClose={closeOverlay}>
      <div className="pq">
        <Symbol name="search" size={24} />
        <input
          data-first
          placeholder="Search Basil"
          aria-label="Search or create"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <ul ref={list} className="scr">
        {rows.map((r, i) => (
          <li key={r.key}>
            {r.under !== rows[i - 1]?.under && <h3>{r.under}</h3>}
            <button type="button" className={cx(i === at && 'on')} onMouseMove={() => i !== at && setAt(i)} onClick={() => run(r)}>
              <span className="mark">{r.mark}</span>
              <span className="grow one">{r.name}</span>
              <span className="mut nw">{r.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
