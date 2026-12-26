import { useState, type KeyboardEvent } from 'react';
import { useBasil } from '../data/store.ts';
import { useDecisions } from '../data/work.ts';
import { compose, go, useUi, type Kind } from '../nav.ts';
import { cx } from './basics.tsx';
import { TILES } from './Dock.tsx';
import { Icon, Symbol } from './icons.tsx';
import { Sheet } from './overlay.tsx';

interface Row {
  key: string;
  icon: string;
  name: string;
  detail?: string;
  run: () => void;
}

function useResults(query: string): Row[] {
  const { tickets, notes, mynotes, tasks } = useBasil();
  const decisions = useDecisions();
  const q = query.trim().toLowerCase();
  const has = (...v: (string | undefined)[]) => v.join(' ').toLowerCase().includes(q);
  const found: Row[] = tickets
    .filter((t) => has(t.title, t.no))
    .map((t) => ({ key: t.id, icon: 'tickets', name: t.title, detail: t.no, run: () => go(t.id) }));
  if (!q) return found.toReversed().slice(0, 8);

  for (const t of tasks)
    if (!t.done && has(t.text)) found.push({ key: t.id, icon: 'tasks', name: t.text, detail: 'My task', run: () => go('today') });
  for (const n of [...mynotes, ...notes])
    if (has(n.title, ...n.blocks.map((b) => b.x)))
      found.push({ key: n.id, icon: 'notes', name: n.title || 'New note', detail: 'Note', run: () => go(`notes/${n.id}`) });
  for (const d of decisions)
    if (has(d.round.dec, d.round.why))
      found.push({
        key: d.round.id,
        icon: 'decisions',
        name: d.round.dec!,
        detail: d.ticket.title,
        run: () => go(`${d.ticket.id}~${d.n}`),
      });
  for (const t of TILES) if (has(t.name)) found.push({ key: t.id, icon: t.id, name: t.name, run: () => go(t.id) });
  const make = (kind: Kind, icon: string, name: string): Row => ({
    key: `new-${kind}`,
    icon,
    name: `${name}: ${query.trim()}`,
    run: () => compose({ kind, title: query.trim() }),
  });
  return [...found.slice(0, 7), make('ticket', 'tickets', 'New ticket'), make('task', 'tasks', 'New task')];
}

export function Search() {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const rows = useResults(query);
  const close = () => useUi.setState({ searching: false });
  const run = (r?: Row) => {
    if (!r) return;
    close();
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
    <Sheet label="Search" className="pal" onClose={close}>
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
              <Icon name={r.icon} size={28} />
              <span className="grow one">{r.name}</span>
              <span className="mut nw">{r.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
