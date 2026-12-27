// Who you are, and how Basil looks to you.
import { useState } from 'react';
import { FACES, teamOf, WALLS, type WallId } from '../../../../shared/model.ts';
import { setLook, useLook, wallPicture } from '../../data/look.ts';
import { usePerson } from '../../data/people.ts';
import { warm } from '../../data/pictures.ts';
import { get, useBasil } from '../../data/store.ts';
import { Avatar, cx, Switch } from '../../parts/basics.tsx';
import { LAYOUTS, THEMES } from '../../parts/MeMenu.tsx';
import { attempt, call } from '../../parts/server.tsx';
import { useWide } from '../../parts/wide.ts';
import { Option, Section } from './parts.tsx';

export function General() {
  const wide = useWide();
  const { layout, theme, wall, slim } = useLook();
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
            {layout === 'dock' && (
              <Option tall name="Wallpaper" about="Behind your window and the Dock. Basil's own changes with day and night.">
                <Walls value={wall} />
              </Option>
            )}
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
  const { name, team, face } = usePerson()(me);
  const [typed, setTyped] = useState<string>();
  const save = async () => {
    const next = typed?.trim();
    if (next && next !== name) await attempt(() => call('PATCH', '/api/me', { name: next }), 'Name saved');
    setTyped(undefined);
  };
  return (
    <Section title="Profile">
      <Option name={name} about={`${teamOf(team).name} team`} start={<Avatar who={me} size={56} />} />
      <Option tall name="Picture" about="Everyone in Basil is something from the garden. Pick who you are today.">
        <div className="faces" role="radiogroup" aria-label="Picture">
          {FACES.map((f) => (
            <button
              type="button"
              key={f}
              role="radio"
              aria-checked={f === face}
              aria-label={f}
              title={f[0]!.toUpperCase() + f.slice(1)}
              onClick={() => attempt(() => get().backend.setFace(f))}
            >
              <img src={`faces/${f}.webp`} alt="" width={52} height={52} draggable={false} />
            </button>
          ))}
        </div>
      </Option>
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

const Walls = ({ value }: { value: WallId }) => (
  <div className="looks walls" role="radiogroup" aria-label="Wallpaper">
    {WALLS.map(({ id, name }) => (
      <button
        type="button"
        key={id}
        role="radio"
        aria-checked={id === value}
        onPointerEnter={() => id !== 'basil' && void warm(wallPicture(id))}
        onClick={() => setLook({ wall: id })}
      >
        <span className="mock" style={{ backgroundImage: id === 'basil' ? undefined : `url(${wallPicture(id, true)})` }} />
        {name}
      </button>
    ))}
  </div>
);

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
