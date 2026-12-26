// Everyone who uses Basil. Super admins decide here what each person can see and do.
import { useState } from 'react';
import { AREAS, FULL, LEVELS, PRESETS, presetOf, teamOf, type Access, type Person, type TeamId } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { get, useBasil } from '../data/store.ts';
import { Avatar, cx, Segments } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Sheet } from '../parts/overlay.tsx';
import { TeamPicker } from '../parts/pickers.tsx';
import { attempt, call, CopySheet } from '../parts/server.tsx';

interface Link {
  title: string;
  text: string;
  url: string;
}
const isAdmin = (p: Person) => p.role === 'admin';
const whatTheyDo = (p: Person) =>
  p.off ? 'Can’t sign in' : isAdmin(p) ? 'Super admin' : (presetOf(p.access ?? FULL)?.name ?? 'Own mix of access');

export function People() {
  const { people, me, admin } = useBasil();
  const kind = useBasil((s) => s.backend.kind);
  const person = usePerson();
  const [opened, setOpened] = useState('');
  const [inviting, setInviting] = useState(false);
  const [link, setLink] = useState<Link | null>(null);
  const current = people.find((p) => p.id === opened);
  const onServer = kind === 'server';

  return (
    <>
      <p className="mut">
        {admin
          ? 'Press a person to choose their team and what they can see and change.'
          : 'A super admin decides what each person can see and change.'}
      </p>
      <div className="group">
        {people.map((p) => {
          const own = p.id === me;
          const shown = own && !onServer ? { ...p, role: admin ? 'admin' : 'user' } : p;
          return (
            <button
              type="button"
              key={p.id}
              className={cx('person', p.off && 'off')}
              disabled={!admin || own}
              onClick={() => setOpened(p.id)}
            >
              <Avatar who={p.id} size={36} />
              <span className="grow">
                <b>
                  {person(p.id).name}
                  {own && ' (you)'}
                </b>
                <span className="mut">
                  {teamOf(p.team).name}
                  {p.email && `, ${p.email}`}
                </span>
              </span>
              <span className="mut">{whatTheyDo(shown)}</span>
              {admin && !own && <Symbol name="next" size={15} />}
            </button>
          );
        })}
      </div>
      {onServer && admin && (
        <button type="button" className="btn pri" onClick={() => setInviting(true)}>
          Invite someone
        </button>
      )}
      {kind === 'claude' && (
        <p className="mut">
          Use Share at the top of this page to add people. They appear here once they open it. On this link, what you choose here changes
          what Basil shows them. On your own server, the server enforces it too, and people join with an invite link.
        </p>
      )}
      {kind === 'sample' && <p className="mut">Accounts and invites work once Basil runs on its server.</p>}
      {current && <PersonSheet person={current} onLink={setLink} onClose={() => setOpened('')} />}
      {inviting && <InviteSheet onLink={setLink} onClose={() => setInviting(false)} />}
      {link && <CopySheet title={link.title} text={link.text} value={link.url} what="Link" onClose={() => setLink(null)} />}
    </>
  );
}

/** Ready-made kinds of access, and under them the exact level for each part of Basil. */
function AccessEditor({ access, onChange }: { access: Access; onChange: (a: Access) => void }) {
  const preset = presetOf(access);
  return (
    <>
      <div className="presets" role="radiogroup" aria-label="Kind of access">
        {PRESETS.map((p) => (
          <button type="button" key={p.id} role="radio" aria-checked={p === preset} onClick={() => onChange(p.access)}>
            <b>{p.name}</b>
            <span className="mut">{p.about}</span>
          </button>
        ))}
      </div>
      <ul className="areas">
        {AREAS.map((a) => (
          <li key={a.id}>
            <span className="grow">
              <b>{a.name}</b>
              <span className="mut">{a.about}</span>
            </span>
            <Segments
              label={a.name}
              value={String(access[a.id])}
              options={LEVELS.map((name, i) => ({ id: String(i), name }))}
              onChange={(v) => onChange({ ...access, [a.id]: Number(v) })}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

interface SheetProps {
  onLink: (link: Link) => void;
  onClose: () => void;
}
function PersonSheet({ person: p, onLink, onClose }: { person: Person } & SheetProps) {
  const kind = useBasil((s) => s.backend.kind);
  const name = usePerson()(p.id).name;
  const admin = isAdmin(p);
  const save = (change: { team?: TeamId; access?: Access }) =>
    attempt(async () => {
      const next = { team: p.team ?? 'design', access: p.access ?? FULL, ...change };
      if (get().backend.setPerson) await get().backend.setPerson!(p.id, next);
      else useBasil.setState((s) => ({ people: s.people.map((x) => (x.id === p.id ? { ...x, ...next } : x)) }));
    });
  const account = (part: { role?: string; off?: boolean }, done: string) => attempt(() => call('PATCH', `/api/people/${p.id}`, part), done);
  const newPassword = () =>
    attempt(async () => {
      const { token } = await call<{ token: string }>('POST', `/api/people/${p.id}/reset`, {});
      onClose();
      onLink({
        title: `New password for ${name}`,
        text: `Send this link to ${name}. It works once, for one day.`,
        url: `${location.origin}/#reset/${token}`,
      });
    });
  return (
    <Sheet label={`What ${name} can do`} className="who" onClose={onClose}>
      <div className="row">
        <Avatar who={p.id} size={44} />
        <div className="grow">
          <h2>{name}</h2>
          <span className="mut">{p.email ?? whatTheyDo(p)}</span>
        </div>
        <TeamPicker label="Team" value={p.team} onChange={(team) => save({ team })} />
      </div>
      {kind === 'server' && !p.off && (
        <Segments
          label="Role"
          value={admin ? 'admin' : 'user'}
          options={[
            { id: 'user', name: 'User' },
            { id: 'admin', name: 'Super admin' },
          ]}
          onChange={(role) => account({ role }, `${name} is now a ${role === 'admin' ? 'super admin' : 'user'}`)}
        />
      )}
      {admin ? (
        <p className="mut">A super admin can see and change everything, and manages people and connections.</p>
      ) : (
        <AccessEditor access={p.access ?? FULL} onChange={(access) => save({ access })} />
      )}
      <div className="row foot-r">
        {kind === 'server' &&
          (p.off ? (
            <button type="button" className="btn" onClick={() => account({ off: false }, `${name} can sign in again`)}>
              Let them sign in again
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={newPassword}>
                New password
              </button>
              <button type="button" className="btn red" onClick={() => account({ off: true }, `${name} can no longer sign in`)}>
                Stop sign-in
              </button>
            </>
          ))}
        <span className="grow" />
        <button type="button" className="btn pri" onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
  );
}

function InviteSheet({ onLink, onClose }: SheetProps) {
  const [team, setTeam] = useState<TeamId>('design');
  const [access, setAccess] = useState(FULL);
  const chooseTeam = (next: TeamId) => {
    setTeam(next);
    // Designers do the work and other teams ask for it. It can still be changed below.
    if (presetOf(access)) setAccess(PRESETS[next === 'design' ? 0 : 1]!.access);
  };
  const invite = () =>
    attempt(async () => {
      const { token } = await call<{ token: string }>('POST', '/api/invites', { team, access });
      onClose();
      onLink({
        title: 'Your invite link',
        text: 'Send this link to one person. It works once, for seven days.',
        url: `${location.origin}/#join/${token}`,
      });
    });
  return (
    <Sheet label="Invite someone" className="who" onClose={onClose}>
      <div className="row">
        <h2 className="grow">Invite someone</h2>
        <TeamPicker label="Team" value={team} onChange={chooseTeam} />
      </div>
      <AccessEditor access={access} onChange={setAccess} />
      <div className="row foot-r">
        <span className="grow" />
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn pri" onClick={invite}>
          Make a link
        </button>
      </div>
    </Sheet>
  );
}
