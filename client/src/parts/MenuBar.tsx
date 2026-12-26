// The strip along the top of the desktop: what you can make, the windows, and search, the time and you.
import { useMinute } from '../data/clock.ts';
import { useLevel } from '../data/store.ts';
import { compose, search, type Kind } from '../nav.ts';
import { close, minimise, openApp, useFront, useShell, zoom } from '../windows.ts';
import { IconButton } from './basics.tsx';
import { Icon, Symbol, type SymbolName } from './icons.tsx';
import { MeMenu } from './MeMenu.tsx';
import { Menu, MenuItem } from './overlay.tsx';
import { TILES } from './tiles.tsx';

const MAKE: { kind: Kind; name: string; symbol: SymbolName; forDesigners?: boolean }[] = [
  { kind: 'ticket', name: 'Ticket', symbol: 'ticket' },
  { kind: 'task', name: 'Task, only for you', symbol: 'todo' },
  { kind: 'note', name: 'Note', symbol: 'note' },
  { kind: 'project', name: 'Project', symbol: 'folder', forDesigners: true },
  { kind: 'sprint', name: 'Sprint', symbol: 'sprint', forDesigners: true },
];

export function MenuBar() {
  const front = useFront();
  const wins = useShell((s) => s.wins);
  const level = useLevel('tickets');
  const open = TILES.filter((t) => wins[t.id]);
  const name = TILES.find((t) => t.id === front && t.id !== 'home')?.name;
  return (
    <header className="menubar">
      <Icon name="basil" size={18} />
      <b>{name ?? 'Basil'}</b>
      <Menu className="mb" button="New">
        {(done) => (
          <ul>
            {MAKE.filter((m) => (m.forDesigners ? level === 2 : m.kind !== 'ticket' || level > 0)).map((m) => (
              <MenuItem key={m.kind} onClick={() => (done(), compose({ kind: m.kind }))}>
                <Symbol name={m.symbol} size={16} />
                {m.name}
              </MenuItem>
            ))}
          </ul>
        )}
      </Menu>
      <Menu className="mb" button="Window">
        {(done) => {
          const act = (f: (app: string) => void) => () => {
            f(front);
            done();
          };
          return (
            <>
              <ul>
                <MenuItem disabled={!name} onClick={act(close)}>
                  Close
                </MenuItem>
                <MenuItem disabled={!name} onClick={act(minimise)}>
                  Minimise
                </MenuItem>
                <MenuItem disabled={!name} onClick={act(zoom)}>
                  Zoom
                </MenuItem>
                <MenuItem disabled={!open.length} onClick={() => (open.forEach((t) => close(t.id)), done())}>
                  Close all
                </MenuItem>
              </ul>
              {open.length > 0 && (
                <ul className="last">
                  {open.map((t) => (
                    <MenuItem key={t.id} on={t.id === front} onClick={() => (openApp(t.id), done())}>
                      {t.name}
                    </MenuItem>
                  ))}
                </ul>
              )}
            </>
          );
        }}
      </Menu>
      <span className="grow" />
      <IconButton icon="search" size={16} label="Search" onClick={search} />
      <IconButton icon="plus" size={17} label="New" onClick={() => compose()} />
      <MeMenu />
      <Clock />
    </header>
  );
}

function Clock() {
  const now = new Date(useMinute());
  return (
    <time>
      {now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
      <span>{now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
    </time>
  );
}
