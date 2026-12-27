// Every shortcut, on one sheet.
import { cx, IconButton } from '../../parts/basics.tsx';
import { Sheet } from '../../parts/overlay.tsx';
import { setDesk } from './desk.ts';
import { SHORTCUTS } from './keys.ts';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const SIGNS: Record<string, string> = {
  mod: isMac ? '⌘' : 'Ctrl',
  alt: isMac ? '⌥' : 'Alt',
  shift: '⇧',
  enter: '↩',
  tab: '⇥',
  escape: 'esc',
  backspace: '⌫',
  pageup: 'PgUp',
  pagedown: 'PgDn',
  '=': '+',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
};
export const Keys = ({ combo, arrows }: { combo: string; arrows?: boolean }) => (
  <kbd>
    {combo.split('+').map((k) => (
      <i key={k}>{arrows && k.startsWith('arrow') ? 'arrows' : (SIGNS[k] ?? k.toUpperCase())}</i>
    ))}
  </kbd>
);
/** What the mouse does isn't in the table, because it has no key. */
const BY_HAND = [
  ['Move around', 'Two fingers, or drag the board'],
  ['Zoom', 'Pinch, or turn the wheel'],
  ['Choose several', '⇧ and drag, or ⇧ and click'],
  ['Move a copy', `${SIGNS.alt} and drag`],
  ['Move freely, off the guides', `${SIGNS.mod} and drag`],
  ['Keep it straight', '⇧ while you drag or draw'],
];

const close = () => setDesk({ help: false });
export const Shortcuts = () => (
  <Sheet label="Shortcuts" className="shortcuts" onClose={close}>
    <div className="row">
      <h2 className="grow">Shortcuts</h2>
      <IconButton icon="x" label="Close" onClick={close} />
    </div>
    <div className="scr">
      <div className="columns">
        <section>
          <h3>By hand</h3>
          {BY_HAND.map(([name, how]) => (
            <p key={name}>
              {name}
              <span className="mut">{how}</span>
            </p>
          ))}
        </section>
        {Object.entries(SHORTCUTS).map(([group, all]) => (
          <section key={group}>
            <h3>{group}</h3>
            {all.map((s) =>
              s.name ? (
                <p key={s.name} className={cx(s.name.length > 30 && 'long')}>
                  {s.name}
                  <Keys combo={s.keys[0]!} arrows />
                </p>
              ) : null,
            )}
          </section>
        ))}
      </div>
    </div>
  </Sheet>
);
