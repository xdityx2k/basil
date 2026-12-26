// You, at the edge of every screen: switch between the dock and the sidebar, and between light and dark.
import { setLook, useLook } from '../data/look.ts';
import { usePerson } from '../data/people.ts';
import { useBasil } from '../data/store.ts';
import { go } from '../nav.ts';
import { Avatar, Segments } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { Menu, MenuItem } from './overlay.tsx';

export const LAYOUTS = [
  { id: 'dock', name: 'Dock' },
  { id: 'sidebar', name: 'Sidebar' },
] as const;
export const THEMES = [
  { id: 'light', name: 'Light' },
  { id: 'dark', name: 'Dark' },
  { id: 'auto', name: 'Auto' },
] as const;

/** `up`: at the bottom of the sidebar, with your name, opening upwards. */
export function MeMenu({ up }: { up?: boolean }) {
  const me = useBasil((s) => s.me);
  const { layout, theme } = useLook();
  const name = usePerson()(me).name;
  return (
    <Menu
      className={up ? 'sn' : 'me'}
      label="You and how Basil looks"
      end={!up}
      up={up}
      button={
        <>
          <Avatar who={me} size={26} />
          {up && <span className="one grow">{name}</span>}
        </>
      }
    >
      {(close) => (
        <div className="look">
          <h3>Layout</h3>
          <Segments label="Layout" value={layout} options={LAYOUTS} onChange={(v) => setLook({ layout: v })} />
          <h3>Appearance</h3>
          <Segments label="Appearance" value={theme} options={THEMES} onChange={(v) => setLook({ theme: v })} />
          <ul className="last">
            <MenuItem onClick={() => (close(), go('settings/people'))}>
              <Symbol name="people" size={16} />
              Invite people
            </MenuItem>
            <MenuItem onClick={() => (close(), go('settings'))}>
              <Symbol name="gear" size={16} />
              Settings
            </MenuItem>
          </ul>
        </div>
      )}
    </Menu>
  );
}
