// How you sign in, and what you are allowed to do.
import { useState, type FormEvent } from 'react';
import { AREAS, FULL, LEVELS, presetOf } from '../../../../shared/model.ts';
import { useBasil } from '../../data/store.ts';
import { attempt, call } from '../../parts/server.tsx';
import { Icon } from '../../parts/icons.tsx';
import { Option, Section } from './parts.tsx';

const signOut = async () => {
  await call('POST', '/api/logout', {}).catch(() => {});
  history.replaceState(null, '', location.pathname);
  location.reload();
};

export function Account() {
  const { kind, desktop } = useBasil((s) => s.backend);
  const email = useBasil((s) => s.people.find((p) => p.id === s.me)?.email);
  const onServer = kind === 'server';
  return (
    <>
      <Section title="Signing in">
        <Option
          name={onServer ? 'Email' : 'Claude account'}
          about={onServer ? email : 'You are signed in to Basil with the account you use for Claude.'}
        >
          {onServer && (
            <button type="button" className="btn sml" onClick={signOut}>
              Sign out
            </button>
          )}
        </Option>
        {onServer && <Password />}
        {desktop && (
          <Option name="Basil app" about="Its own window, outside the browser." start={<Icon name="basil" size={36} />}>
            <button type="button" className="btn sml" onClick={desktop.go}>
              {desktop.installed ? 'Open' : 'Install'}
            </button>
          </Option>
        )}
      </Section>
      <Allowed />
      <Section title="Who sees what">
        <Option name="Only you" about="Your tasks, your private notes, your pet and how Basil looks." />
        <Option name="The people in it" about="Conversations in the Inbox, and boards you share with a few people." />
        <Option name="Everyone with access" about="Tickets, revisions, projects, decisions and boards that are open to the team." />
      </Section>
    </>
  );
}

function Password() {
  const [password, setPassword] = useState({ old: '', next: '' });
  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (await attempt(() => call('POST', '/api/me/password', password), 'Password changed. Other devices were signed out.'))
      setPassword({ old: '', next: '' });
  };
  return (
    <Option tall name="Password" about="Changing it signs you out everywhere else.">
      <form className="two-in" onSubmit={change}>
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
          placeholder="New, 10 characters or more"
          aria-label="New password"
          value={password.next}
          onChange={(e) => setPassword({ ...password, next: e.target.value })}
        />
        <button className="btn" disabled={!password.old || password.next.length < 10}>
          Change
        </button>
      </form>
    </Option>
  );
}

function Allowed() {
  const admin = useBasil((s) => s.admin);
  const access = useBasil((s) => s.access) ?? FULL;
  if (admin)
    return (
      <Section title="What you can do">
        <Option name="Super admin" about="You see and change everything, and manage people, access and connections." />
      </Section>
    );
  return (
    <Section title="What you can do" about={`${presetOf(access)?.name ?? 'Your own mix'}. A super admin can change this.`}>
      {AREAS.map((a) => (
        <Option key={a.id} name={a.name} about={a.about}>
          <span className="mut">{LEVELS[access[a.id]]}</span>
        </Option>
      ))}
    </Section>
  );
}
