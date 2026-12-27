// Picks a ticket or a project to put in a message.
import { useState } from 'react';
import { useBasil } from '../data/store.ts';
import { statusOf } from '../data/work.ts';
import { ProjectMark, Ring } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { Menu, MenuItem } from './overlay.tsx';

export function ShareMenu({ onPick }: { onPick: (link: string) => void }) {
  return (
    <Menu className="ib" up label="Share a ticket or project" button={<Symbol name="ticket" />}>
      {(close) => <Choices onPick={(link) => (onPick(link), close())} />}
    </Menu>
  );
}
function Choices({ onPick }: { onPick: (link: string) => void }) {
  const [query, setQuery] = useState('');
  const has = (...v: string[]) => v.join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const tickets = useBasil((s) => s.tickets).filter((t) => has(t.no, t.title));
  const projects = useBasil((s) => s.projects).filter((p) => has(p.name));
  return (
    <>
      <input
        autoFocus
        className="inp"
        aria-label="Find a ticket or project"
        placeholder="Find"
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="scr sharing">
        {tickets
          .toSorted((a, b) => (a.at < b.at ? 1 : -1))
          .map((t) => (
            <MenuItem key={t.id} onClick={() => onPick(t.id)}>
              <Ring stage={statusOf(t)} />
              <span className="one">{t.title}</span>
            </MenuItem>
          ))}
        {projects.map((p) => (
          <MenuItem key={p.id} onClick={() => onPick(`projects/${p.id}`)}>
            <ProjectMark project={p} />
            <span className="one">{p.name}</span>
          </MenuItem>
        ))}
      </ul>
    </>
  );
}
