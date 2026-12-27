import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { STAGES, type Sprint } from '../../../shared/model.ts';
import { setLook, useLook } from '../data/look.ts';
import { usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { dayMonth, dayOf, longDay } from '../data/time.ts';
import { ensureTag, inOrder } from '../data/work.ts';
import { compose, go, press, useRoute } from '../nav.ts';
import { AddLine, Avatar, Corner, cx, IconButton, plural, Ring, Tag } from '../parts/basics.tsx';
import { Icon, Symbol, type SymbolName } from '../parts/icons.tsx';
import { LAYOUTS, THEMES } from '../parts/MeMenu.tsx';
import { TagEditor } from '../parts/pickers.tsx';
import { SprintSheet } from '../parts/SprintSheet.tsx';
import { attempt, call, CopySheet } from '../parts/server.tsx';
import { People } from './People.tsx';

interface Tab {
  id: string;
  name: string;
  icon: SymbolName;
  /** The colour behind its symbol, as in the settings on a Mac. */
  tint: string;
  Page: () => ReactNode;
}
const TABS: Tab[][] = [
  [
    { id: 'people', name: 'People and access', icon: 'people', tint: '#2f80f7', Page: People },
    { id: 'connections', name: 'Agents and apps', icon: 'plug', tint: '#34b35a', Page: Connections },
  ],
  [
    { id: 'look', name: 'Appearance', icon: 'sun', tint: '#1d1d1f', Page: Appearance },
    { id: 'sprints', name: 'Sprints', icon: 'sprint', tint: '#f0592a', Page: Sprints },
    { id: 'tags', name: 'Tags', icon: 'tag', tint: '#8a63f0', Page: TagList },
  ],
];
const YOU: Tab = { id: 'you', name: 'Account', icon: 'person', tint: '#8e8e93', Page: You };

export default function Settings() {
  const tab = useRoute().rest;
  const current = [...TABS.flat(), YOU].find((t) => t.id === tab) ?? TABS[0]![0]!;
  const me = useBasil((s) => s.me);
  const admin = useBasil((s) => s.admin);
  const name = usePerson()(me).name;
  const open = (t: Tab) => press(() => go(`settings/${t.id}`));
  return (
    <div className={cx('split', tab && 'open')}>
      <div className="side">
        <header className="bar">
          <h1>Settings</h1>
        </header>
        <div className="scr">
          <button type="button" className={cx('sn', 'you', current === YOU && 'on')} {...open(YOU)}>
            <Avatar who={me} size={40} />
            <span>
              <b className="one">{name}</b>
              <span className="mut">{admin ? 'Super admin' : 'User'}</span>
            </span>
          </button>
          {TABS.map((group, i) => (
            <div key={i} className="tabgroup">
              {group.map((t) => (
                <button type="button" key={t.id} className={cx('sn', t === current && 'on')} aria-current={t === current} {...open(t)}>
                  <span className="tile" style={{ background: t.tint }}>
                    <Symbol name={t.icon} size={16} />
                  </span>
                  {t.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="pane">
        <header className="bar">
          <IconButton icon="back" label="All settings" className="only-s" onClick={() => go('settings')} />
          <h1>{current.name}</h1>
          <span className="grow" />
          <Corner />
        </header>
        <div className="body">
          <div className="set">
            <current.Page />
          </div>
        </div>
      </div>
    </div>
  );
}

function Appearance() {
  const { layout, theme } = useLook();
  return (
    <>
      <section>
        <h2>Light or dark</h2>
        <Looks label="Light or dark" options={THEMES} value={theme} onChange={(v) => setLook({ theme: v })} kind="theme" />
      </section>
      <section>
        <h2>Layout</h2>
        <Looks label="Layout" options={LAYOUTS} value={layout} onChange={(v) => setLook({ layout: v })} kind="layout" />
      </section>
      <p className="mut">Only you see Basil this way. It follows you to your other devices.</p>
    </>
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

function Sprints() {
  const sprints = inOrder(useBasil((s) => s.sprints)).toReversed();
  const tickets = useBasil((s) => s.tickets);
  const mayChange = useLevel('tickets') === 2;
  const [open, setOpen] = useState<Sprint>();
  const today = dayOf();
  return (
    <>
      <p className="mut">
        A sprint is a stretch of time with a goal, inside a project or on its own. A ticket only needs one if it helps you plan.
      </p>
      <div className="group">
        {sprints.map((s) => (
          <button type="button" className="person" key={s.id} disabled={!mayChange} onClick={() => setOpen(s)}>
            <span className="grow">
              <b>{s.name}</b>
              <span className="mut">{s.goal || 'No goal yet'}</span>
            </span>
            <span className="mut nw">
              {s.from <= today && s.to >= today ? 'Now, ' : ''}
              {dayMonth(s.from)} to {dayMonth(s.to)}, {plural(tickets.filter((t) => t.sprint === s.id).length, 'ticket')}
            </span>
            <Symbol name="next" size={15} />
          </button>
        ))}
        {!sprints.length && <p className="mut none-yet">No sprints yet</p>}
      </div>
      {mayChange && (
        <button type="button" className="btn pri" onClick={() => compose({ kind: 'sprint' })}>
          New sprint
        </button>
      )}
      {open && <SprintSheet sprint={open} onDone={() => setOpen(undefined)} />}
    </>
  );
}

function Connections() {
  const { kind, figma } = useBasil((s) => s.backend);
  const server = useBasil((s) => s.server);
  const onServer = kind === 'server';
  const figmaText = figma
    ? onServer
      ? 'New comments arrive by themselves.'
      : 'Captures frames and comments through your Figma connector.'
    : onServer
      ? 'Needs a Figma token on the server.'
      : 'Comments need your Figma connector.';
  return (
    <>
      <Agents />
      <section>
        <h2>Apps</h2>
        <div className="group">
          <Connection icon="figma" name="Figma" text={figmaText}>
            <span className="mut">{figma ? 'On' : 'Off'}</span>
          </Connection>
          <Connection
            icon="whatsapp"
            name="WhatsApp"
            text={
              server.whatsapp
                ? 'Messages forwarded to your Basil number land in the inbox.'
                : 'Paste messages from your group into the inbox.'
            }
          >
            {server.whatsapp ? (
              <span className="mut">On</span>
            ) : (
              <button type="button" className="btn sml" onClick={() => go('inbox')}>
                Open inbox
              </button>
            )}
          </Connection>
          <Connection
            icon="tomato"
            name="Tomato"
            text={
              server.tomato
                ? 'Tickets marked for Tomato are sent as they change.'
                : 'Tickets can be marked for Tomato. Sending waits for engineering’s address.'
            }
          >
            <span className="mut">{server.tomato ? 'On' : 'Off'}</span>
          </Connection>
        </div>
      </section>
      <section>
        <h2>What engineering sees</h2>
        <div className="group thin">
          {STAGES.map((s) => (
            <div key={s.id}>
              <Ring stage={s.id} />
              <span className="grow">{s.name}</span>
              <span className="mut">{s.tomato}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
const Connection = ({ icon, name, text, children }: { icon: string; name: string; text: string; children?: ReactNode }) => (
  <div>
    <Icon name={icon} size={40} />
    <div className="grow">
      <b>{name}</b>
      <span className="mut">{text}</span>
    </div>
    {children}
  </div>
);

interface Agent {
  id: string;
  name: string;
  perms: string[];
  used: string | null;
}
const PERMS = [
  { id: 'read', name: 'Read tickets and decisions' },
  { id: 'create', name: 'Create tickets' },
  { id: 'feedback', name: 'Add feedback' },
  { id: 'move', name: 'Move stages' },
];
function Agents() {
  const admin = useBasil((s) => s.admin);
  const onServer = useBasil((s) => s.backend.kind === 'server');
  const manages = onServer && admin;
  const [agents, setAgents] = useState<Agent[]>([]);
  const [made, setMade] = useState<{ name: string; url: string } | null>(null);
  const load = async () => setAgents((await call<{ agents: Agent[] }>('GET', '/api/agents')).agents);
  useEffect(() => {
    if (manages) void attempt(load);
  }, [manages]);

  const add = (name: string) =>
    attempt(async () => {
      const { token } = await call<{ token: string }>('POST', '/api/agents', { name, perms: ['read'] });
      setMade({ name, url: `${location.origin}/mcp/${token}` });
      await load();
    });
  const flip = async (a: Agent, perm: string) => {
    const perms = a.perms.includes(perm) ? a.perms.filter((p) => p !== perm) : [...a.perms, perm];
    setAgents(agents.map((x) => (x.id === a.id ? { ...x, perms } : x)));
    if (!(await attempt(() => call('PATCH', `/api/agents/${a.id}`, { perms })))) await attempt(load);
  };
  const disconnect = (a: Agent) => attempt(() => call('DELETE', `/api/agents/${a.id}`).then(load), `${a.name} disconnected`);

  return (
    <section>
      <h2>Agents</h2>
      <p className="mut">
        Connect Claude, ChatGPT or any agent that supports MCP. Each one gets its own link, and does only what you allow.
      </p>
      {!manages && (
        <div className="group">
          <Connection
            icon="agents"
            name={onServer ? 'Managed by a super admin' : 'Ready on your own server'}
            text={onServer ? 'Ask one of them to connect an agent.' : 'The server has a working MCP address for every agent you add.'}
          />
        </div>
      )}
      {agents.length > 0 && (
        <div className="group">
          {agents.map((a) => (
            <div key={a.id} className="ag">
              <Icon name="agents" size={40} />
              <div className="grow">
                <b>{a.name}</b>
                <span className="mut">{a.used ? `Last used ${longDay(a.used)}` : 'Not used yet'}</span>
              </div>
              <button type="button" className="btn sml" onClick={() => disconnect(a)}>
                Disconnect
              </button>
              <div className="perm">
                {PERMS.map((p) => (
                  <label key={p.id}>
                    <input type="checkbox" checked={a.perms.includes(p.id)} onChange={() => flip(a, p.id)} />
                    {p.name}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {manages && <AddLine button="Connect" placeholder="Name an agent, such as Claude" onAdd={add} />}
      {made && (
        <CopySheet
          title={`Connect ${made.name}`}
          text={`In ${made.name}, add a custom connector and paste this address. It’s shown once, and works like a password.`}
          value={made.url}
          what="Address"
          onClose={() => setMade(null)}
        />
      )}
    </section>
  );
}

function TagList() {
  const tags = useBasil((s) => s.tags);
  const tickets = useBasil((s) => s.tickets);
  const [editing, setEditing] = useState('');
  return (
    <>
      <p className="mut">Anyone on the team can make, rename, recolour or delete a tag.</p>
      <ul className="list">
        {tags.map((t) =>
          editing === t.id ? (
            <TagEditor key={t.id} tag={t} onDone={() => setEditing('')} />
          ) : (
            <li key={t.id}>
              <span className="grow">
                <Tag tag={t} />
              </span>
              <span className="mut">{plural(tickets.filter((x) => x.tags?.includes(t.id)).length, 'ticket')}</span>
              <IconButton icon="edit" size={16} label={`Edit ${t.name}`} onClick={() => setEditing(t.id)} />
            </li>
          ),
        )}
      </ul>
      <AddLine placeholder="New tag" onAdd={ensureTag} />
    </>
  );
}

function You() {
  const me = useBasil((s) => s.me);
  const admin = useBasil((s) => s.admin);
  const { kind, desktop } = useBasil((s) => s.backend);
  const name = usePerson()(me).name;
  const [password, setPassword] = useState({ old: '', next: '' });
  const onServer = kind === 'server';
  const signOut = async () => {
    await call('POST', '/api/logout', {}).catch(() => {});
    history.replaceState(null, '', location.pathname);
    location.reload();
  };
  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (await attempt(() => call('POST', '/api/me/password', password), 'Password changed. Other devices were signed out.'))
      setPassword({ old: '', next: '' });
  };
  return (
    <>
      <div className="group">
        <div>
          <Avatar who={me} size={44} />
          <div className="grow">
            <b>{name}</b>
            <span className="mut">{admin ? 'Super admin' : 'User'}</span>
          </div>
          {onServer && (
            <button type="button" className="btn sml" onClick={signOut}>
              Sign out
            </button>
          )}
        </div>
      </div>
      {onServer && (
        <>
          <section>
            <h2>Name</h2>
            <AddLine button="Save" placeholder={name} onAdd={(v) => attempt(() => call('PATCH', '/api/me', { name: v }))} />
          </section>
          <section>
            <h2>Password</h2>
            <form className="stack" onSubmit={changePassword}>
              <input
                className="inp"
                type="password"
                autoComplete="current-password"
                placeholder="Current password"
                aria-label="Current password"
                value={password.old}
                onChange={(e) => setPassword({ ...password, old: e.target.value })}
              />
              <input
                className="inp"
                type="password"
                autoComplete="new-password"
                placeholder="New password, 10 characters or more"
                aria-label="New password"
                value={password.next}
                onChange={(e) => setPassword({ ...password, next: e.target.value })}
              />
              <button className="btn" disabled={!password.old || password.next.length < 10}>
                Change password
              </button>
            </form>
          </section>
        </>
      )}
      {desktop && (
        <section>
          <h2>On your computer</h2>
          <div className="group">
            <Connection icon="basil" name="Basil app" text="Its own window, outside the browser.">
              <button type="button" className="btn sml" onClick={desktop.go}>
                {desktop.installed ? 'Open' : 'Install'}
              </button>
            </Connection>
          </div>
        </section>
      )}
    </>
  );
}
