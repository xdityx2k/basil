// What Basil talks to: agents through MCP, and the apps your team already uses.
import { useEffect, useState } from 'react';
import { STAGES } from '../../../../shared/model.ts';
import { useBasil } from '../../data/store.ts';
import { longDay } from '../../data/time.ts';
import { go } from '../../nav.ts';
import { AddLine, cx, Ring } from '../../parts/basics.tsx';
import { Icon } from '../../parts/icons.tsx';
import { attempt, call, CopySheet } from '../../parts/server.tsx';
import { Option, Section } from './parts.tsx';

export function Connections() {
  const { kind, figma } = useBasil((s) => s.backend);
  const { whatsapp, tomato } = useBasil((s) => s.server);
  const onServer = kind === 'server';
  return (
    <>
      <Agents />
      <Section title="Apps">
        <Option
          name="Figma"
          about={
            onServer
              ? figma
                ? 'New comments arrive by themselves.'
                : 'Needs a Figma token on the server.'
              : figma
                ? 'Captures frames and comments through your Figma connector.'
                : 'Comments need your Figma connector.'
          }
          start={<Icon name="figma" size={36} />}
        >
          <State on={!!figma} />
        </Option>
        <Option
          name="WhatsApp"
          about={whatsapp ? 'Messages forwarded to your Basil number land in the inbox.' : 'Paste messages from your group into the inbox.'}
          start={<Icon name="whatsapp" size={36} />}
        >
          {whatsapp ? (
            <State on />
          ) : (
            <button type="button" className="btn sml" onClick={() => go('inbox')}>
              Open inbox
            </button>
          )}
        </Option>
        <Option
          name="Tomato"
          about={
            tomato
              ? 'Tickets marked for Tomato are sent as they change.'
              : 'Tickets can be marked for Tomato. Sending waits for engineering’s address.'
          }
          start={<Icon name="tomato" size={36} />}
        >
          <State on={!!tomato} />
        </Option>
      </Section>
      <Section title="What engineering sees" about="Each design status, as it is called in Tomato.">
        {STAGES.map((s) => (
          <Option key={s.id} name={s.name} start={<Ring stage={s.id} />}>
            <span className="mut">{s.tomato}</span>
          </Option>
        ))}
      </Section>
    </>
  );
}
const State = ({ on }: { on: boolean }) => <span className={cx('state', on && 'on')}>{on ? 'Connected' : 'Not connected'}</span>;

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
  { id: 'move', name: 'Move tickets' },
];
function Agents() {
  const onServer = useBasil((s) => s.backend.kind === 'server');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [made, setMade] = useState<{ name: string; url: string }>();
  const load = async () => setAgents((await call<{ agents: Agent[] }>('GET', '/api/agents')).agents);
  useEffect(() => {
    if (onServer) void attempt(load);
  }, [onServer]);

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
    <Section
      title="Agents"
      about="Connect Claude, ChatGPT or any agent that supports MCP. Each one gets its own link, and does only what you allow."
    >
      {!onServer && (
        <Option
          name="Ready on your own server"
          about="The server has a working MCP address for every agent you add. This link can’t receive agents."
          start={<Icon name="agents" size={36} />}
        />
      )}
      {agents.map((a) => (
        <Option
          key={a.id}
          tall
          name={
            <span className="row">
              <Icon name="agents" size={36} />
              <span className="grow">
                {a.name}
                <span className="mut">{a.used ? `Last used ${longDay(a.used)}` : 'Not used yet'}</span>
              </span>
              <button type="button" className="btn sml" onClick={() => disconnect(a)}>
                Disconnect
              </button>
            </span>
          }
        >
          <div className="perm">
            {PERMS.map((p) => (
              <label key={p.id}>
                <input type="checkbox" checked={a.perms.includes(p.id)} onChange={() => flip(a, p.id)} />
                {p.name}
              </label>
            ))}
          </div>
        </Option>
      ))}
      {onServer && <AddLine button="Connect" placeholder="Name an agent, such as Claude" onAdd={add} />}
      {made && (
        <CopySheet
          title={`Connect ${made.name}`}
          text={`In ${made.name}, add a custom connector and paste this address. It’s shown once, and works like a password.`}
          value={made.url}
          what="Address"
          onClose={() => setMade(undefined)}
        />
      )}
    </Section>
  );
}
