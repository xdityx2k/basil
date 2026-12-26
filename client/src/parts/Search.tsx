import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { pageText } from '../data/board.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { useDecisions } from '../data/work.ts';
import { closeOverlay, compose, go, type Kind } from '../nav.ts';
import { cx, Ring } from './basics.tsx';
import { Symbol, type SymbolName } from './icons.tsx';
import { Sheet } from './overlay.tsx';
import { TILES, useMayOpen } from './tiles.tsx';

interface Row {
  key: string;
  mark: ReactNode;
  name: string;
  detail?: string;
  run: () => void;
}
const MOST = 8;
const symbol = (name: SymbolName) => <Symbol name={name} size={19} />;

function useResults(query: string): Row[] {
  const { tickets, notes, mynotes, items, myitems, tasks } = useBasil();
  const decisions = useDecisions();
  const mayOpen = useMayOpen();
  const mayAsk = useLevel('tickets') > 0;
  const typed = query.trim();
  const q = typed.toLowerCase();
  const has = (...v: (string | undefined)[]) => v.join(' ').toLowerCase().includes(q);
  const ticketRows = tickets
    .filter((t) => has(t.title, t.no))
    .toSorted((a, b) => (a.at < b.at ? 1 : -1))
    .map((t) => ({ key: t.id, mark: <Ring stage={t.stage} size={17} />, name: t.title, detail: t.no, run: () => go(t.id) }));
  if (!q) return ticketRows.slice(0, MOST);

  const found: Row[] = [
    ...TILES.filter((t) => has(t.name) && mayOpen(t.id)).map((t) => ({
      key: t.id,
      mark: symbol(t.symbol),
      name: t.name,
      run: () => go(t.id),
    })),
    ...ticketRows,
    ...tasks
      .filter((t) => !t.done && has(t.text))
      .map((t) => ({ key: t.id, mark: symbol('todo'), name: t.text, detail: 'My task', run: () => go('today') })),
    ...[...mynotes, ...notes]
      .filter((n) => has(n.title, pageText(n)))
      .map((n) => ({ key: n.id, mark: symbol('page'), name: n.title || 'New page', detail: 'Page', run: () => go(`notes/${n.id}`) })),
    ...[...myitems, ...items]
      .filter((i) => i.text && has(i.text))
      .map((i) => ({ key: i.id, mark: symbol('note'), name: i.text!, detail: 'On the board', run: () => go(`notes/${i.id}`) })),
    ...decisions
      .filter((d) => has(d.round.dec, d.round.why))
      .map((d) => ({
        key: d.round.id,
        mark: symbol('review'),
        name: d.round.dec!,
        detail: d.ticket.title,
        run: () => go(`${d.ticket.id}~${d.n}`),
      })),
  ];
  const make = (kind: Kind, name: string): Row => ({
    key: `new-${kind}`,
    mark: symbol('plus'),
    name: `${name}: ${typed}`,
    run: () => compose({ kind, title: typed }),
  });
  return [...found.slice(0, MOST), ...(mayAsk ? [make('ticket', 'New ticket')] : []), make('task', 'New task')];
}

export function Search() {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const rows = useResults(query);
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
        <Symbol name="search" size={20} />
        <input
          data-first
          placeholder="Search or create"
          aria-label="Search or create"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <ul>
        {rows.map((r, i) => (
          <li key={r.key}>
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
