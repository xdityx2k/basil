// Who you are, and how Basil looks to you.
import { useState } from 'react';
import { teamOf } from '../../../../shared/model.ts';
import { setLook, useLook } from '../../data/look.ts';
import { usePerson } from '../../data/people.ts';
import { useBasil } from '../../data/store.ts';
import { Avatar, cx, Switch } from '../../parts/basics.tsx';
import { LAYOUTS, THEMES } from '../../parts/MeMenu.tsx';
import { attempt, call } from '../../parts/server.tsx';
import { useWide } from '../../parts/wide.ts';
import { Option, Section } from './parts.tsx';

export function General() {
  const wide = useWide();
  const { layout, theme, slim } = useLook();
  return (
    <>
      <Profile />
      <Section title="Appearance" about="Only you see Basil this way. It follows you to your other devices.">
        <Option tall name="Colour">
          <Looks label="Colour" options={THEMES} value={theme} onChange={(v) => setLook({ theme: v })} kind="theme" />
        </Option>
        {wide && (
          <>
            <Option tall name="Layout" about="A Dock with your apps along the bottom, or a sidebar with your projects.">
              <Looks label="Layout" options={LAYOUTS} value={layout} onChange={(v) => setLook({ layout: v })} kind="layout" />
            </Option>
            {layout === 'sidebar' && (
              <Option name="Narrow sidebar" about="Only symbols, to leave more room for the work.">
                <Switch on={slim} label="Narrow sidebar" onClick={() => setLook({ slim: !slim })} />
              </Option>
            )}
          </>
        )}
      </Section>
      <Section title="Keyboard">
        {KEYS.map(({ name, keys }) => (
          <Option key={name} name={name}>
            <span className="keys">
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </span>
          </Option>
        ))}
      </Section>
    </>
  );
}

const COMMAND = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl';
const KEYS = [
  { name: 'Search everything', keys: [COMMAND, 'K'] },
  { name: 'New ticket, task, project or sprint', keys: ['C'] },
  { name: 'Close what is open', keys: ['Esc'] },
  { name: 'Every shortcut on a board', keys: ['?'] },
];

function Profile() {
  const me = useBasil((s) => s.me);
  const onServer = useBasil((s) => s.backend.kind === 'server');
  const { name, team } = usePerson()(me);
  const [typed, setTyped] = useState<string>();
  const save = async () => {
    const next = typed?.trim();
    if (next && next !== name) await attempt(() => call('PATCH', '/api/me', { name: next }), 'Name saved');
    setTyped(undefined);
  };
  return (
    <Section title="Profile">
      <Option name={name} about={`${teamOf(team).name} team`} start={<Avatar who={me} size={56} />} />
      <Option name="Name" about={onServer ? 'What everyone sees next to your work.' : 'Comes from your Claude account.'}>
        <input
          className="inp"
          aria-label="Name"
          maxLength={80}
          readOnly={!onServer}
          value={typed ?? name}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </Option>
    </Section>
  );
}

interface LooksProps<T extends string> {
  label: string;
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (v: T) => void;
  kind: 'theme' | 'layout';
}
/** Choices shown as a small drawing of the window. */
const Looks = <T extends string>({ label, options, value, onChange, kind }: LooksProps<T>) => (
  <div className="looks" role="radiogroup" aria-label={label}>
    {options.map((o) => (
      <button type="button" key={o.id} role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}>
        <span className={cx('mock', `${kind}-${o.id}`)}>
          <i />
          <i />
          <i />
        </span>
        {o.name}
      </button>
    ))}
  </div>
);
