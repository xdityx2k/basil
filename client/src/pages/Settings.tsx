import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { STAGES, type Person } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { friendly, get, useBasil } from '../data/store.ts';
import { longDay } from '../data/time.ts';
import { ensureTag } from '../data/work.ts';
import { go, press, toast } from '../nav.ts';
import { AddLine, Avatar, cx, IconButton, plural, Ring, Tag } from '../parts/basics.tsx';
import { Icon, Symbol, type SymbolName } from '../parts/icons.tsx';
import { Menu, MenuItem, Sheet } from '../parts/overlay.tsx';
import { TagEditor } from '../parts/pickers.tsx';

const TABS: { id: string; name: string; icon: SymbolName; Page: () => ReactNode }[] = [
  { id: 'people', name: 'People', icon: 'people', Page: People },
  { id: 'connections', name: 'Connections', icon: 'plug', Page: Connections },
  { id: 'tags', name: 'Tags', icon: 'tag', Page: TagList },
  { id: 'you', name: 'You', icon: 'person', Page: You },
];

export function Settings({ tab }: { tab: string }) {
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]!;
  return (
    <div className={cx('split', tab && 'open')}>
      <div className="side">
        <header className="bar">
          <h1>Settings</h1>
        </header>
        <div className="scr">
          {TABS.map((t) => (
            <button
              type="button"
              key={t.id}
              className={cx('sn', t === current && 'on')}
              aria-current={t === current}
              {...press(() => go(`settings/${t.id}`))}
            >
              <Symbol name={t.icon} />
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <div className="pane">
        <header className="bar">
          <IconButton icon="back" label="All settings" className="only-s" onClick={() => go('settings')} />
          <h1>{current.name}</h1>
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

/* Talking to the server. Only the server version has accounts and agents. */
const call = <T = unknown,>(method: string, url: string, body: unknown = undefined) => get().backend.call!<T>(method, url, body);
const attempt = async (work: () => Promise<unknown>, done?: string) => {
  try {
    await work();
    if (done) toast(done);
    return true;
  } catch (e) {
    toast(friendly(e, 'That didn’t work. Try again.'));
    return false;
  }
};

/** An address that is shown once, to be copied and sent. */
function CopySheet({
  title,
  text,
  value,
  what,
  onClose,
}: {
  title: string;
  text: string;
  value: string;
  what: string;
  onClose: () => void;
}) {
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => toast(`${what} copied`),
      () => toast('Copying is blocked here. Select the text and copy it.'),
    );
  return (
    <Sheet label={title} onClose={onClose}>
      <h2>{title}</h2>
      <p className="mut">{text}</p>
      <input className="inp" readOnly aria-label={what} value={value} onFocus={(e) => e.target.select()} />
      <div className="row">
        <span className="grow" />
        <button type="button" className="btn" onClick={onClose}>
          Done
        </button>
        <button type="button" className="btn pri" onClick={copy}>
          Copy {what.toLowerCase()}
        </button>
      </div>
    </Sheet>
  );
}

function People() {
  const { people, me, admin } = useBasil();
  const kind = useBasil((s) => s.backend.kind);
  const person = usePerson();
  const [link, setLink] = useState<{ title: string; text: string; url: string } | null>(null);
  const onServer = kind === 'server';

  const invite = () =>
    attempt(async () => {
      const { token } = await call<{ token: string }>('POST', '/api/invites', {});
      setLink({
        title: 'Invite someone',
        text: 'Send this link to one person. It works once, for seven days.',
        url: `${location.origin}/#join/${token}`,
      });
    });
  const newPassword = (p: Person) =>
    attempt(async () => {
      const { token } = await call<{ token: string }>('POST', `/api/people/${p.id}/reset`, {});
      setLink({
        title: `New password for ${p.name}`,
        text: `Send this link to ${p.name}. It works once, for one day.`,
        url: `${location.origin}/#reset/${token}`,
      });
    });
  const isAdmin = (p: Person) => (!onServer && p.id === me ? admin : p.role === 'admin');

  return (
    <>
      <p className="mut">
        A super admin invites people, sets roles and manages connections. Everyone else can do all the design work, including making tags.
      </p>
      <div className="group">
        {people.map((p) => {
          const example = !onServer && !p.uid && p.id !== me;
          return (
            <div key={p.id} className={cx(p.off && 'off')}>
              <Avatar who={p.id} size={36} />
              <div className="grow">
                <b>
                  {person(p.id).name}
                  {p.id === me && ' (you)'}
                </b>
                {(p.email || example) && <span className="mut">{p.email ?? 'Example person'}</span>}
              </div>
              {onServer && admin && p.id !== me ? (
                <RoleMenu person={p} onNewPassword={() => newPassword(p)} />
              ) : (
                !example && <span className="mut">{isAdmin(p) ? 'Super admin' : 'User'}</span>
              )}
            </div>
          );
        })}
      </div>
      {onServer && admin && (
        <button type="button" className="btn pri" onClick={invite}>
          Invite someone
        </button>
      )}
      {kind === 'claude' && (
        <p className="mut">
          Use Share at the top of this page to add people, with edit access if they’ll add things. They appear here once they open it. On
          your own server they create their own accounts from an invite link.
        </p>
      )}
      {kind === 'sample' && <p className="mut">Accounts and invites work once Basil runs on its server.</p>}
      {link && <CopySheet title={link.title} text={link.text} value={link.url} what="Link" onClose={() => setLink(null)} />}
    </>
  );
}
function RoleMenu({ person: p, onNewPassword }: { person: Person; onNewPassword: () => void }) {
  const isAdmin = p.role === 'admin';
  const change = (part: { role?: string; off?: boolean }, done: string) => attempt(() => call('PATCH', `/api/people/${p.id}`, part), done);
  return (
    <Menu end label={`Role of ${p.name}`} button={p.off ? 'No access' : isAdmin ? 'Super admin' : 'User'}>
      {(close) => (
        <ul onClick={close}>
          {p.off ? (
            <MenuItem onClick={() => change({ off: false }, `${p.name} can sign in again`)}>Give access back</MenuItem>
          ) : (
            <>
              <MenuItem
                onClick={() => change({ role: isAdmin ? 'user' : 'admin' }, `${p.name} is now a ${isAdmin ? 'user' : 'super admin'}`)}
              >
                {isAdmin ? 'Make a user' : 'Make a super admin'}
              </MenuItem>
              <MenuItem onClick={onNewPassword}>New password link</MenuItem>
              <MenuItem red onClick={() => change({ off: true }, `${p.name} can no longer sign in`)}>
                Remove access
              </MenuItem>
            </>
          )}
        </ul>
      )}
    </Menu>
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
