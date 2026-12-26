// Everyone who uses Basil. Super admins decide here what each person can see and do.
import { useState } from 'react';
import { AREAS, FULL, LEVELS, PRESETS, presetOf, teamOf, type Access, type Person, type TeamId } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { get, NEWCOMERS, useBasil } from '../data/store.ts';
import { Avatar, Avatars, cx, Segments } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Menu, MenuItem, Sheet } from '../parts/overlay.tsx';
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
      <div className="invite">
        <Avatars who={people.map((p) => p.id)} size={40} most={6} />
        <h2>{admin ? 'Bring your team in' : 'Your team'}</h2>
        <p className="mut">
          {admin
            ? 'Designers do the work. Other teams ask for it and follow along. You decide what each person can see and change.'
            : 'A super admin decides what each person can see and change.'}
        </p>
        {admin && (
          <button type="button" className="btn pri big" onClick={() => setInviting(true)}>
            <Symbol name="plus" />
            Invite people
          </button>
        )}
      </div>
      <section>
        <h2>
          In Basil <span className="mut">{people.filter((p) => !p.off).length}</span>
        </h2>
        <div className="group">
          {people.map((p) => {
            const own = p.id === me;
            const shown = own && !onServer ? { ...p, role: admin ? 'admin' : 'user' } : p;
            return (
              <div key={p.id} className={cx(p.off && 'off')}>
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
                {admin && !own ? (
                  <AccessMenu person={p} onMore={() => setOpened(p.id)} />
                ) : (
                  <span className="mut">{whatTheyDo(shown)}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>
      {kind === 'claude' && (
        <p className="mut">On this link, access changes what Basil shows people. On your own server, the server enforces it too.</p>
      )}
      {current && <PersonSheet person={current} onLink={setLink} onClose={() => setOpened('')} />}
      {inviting &&
        (onServer ? (
          <InviteSheet onLink={setLink} onClose={() => setInviting(false)} />
        ) : (
          <HowToShare onClose={() => setInviting(false)} />
        ))}
      {link && <CopySheet title={link.title} text={link.text} value={link.url} what="Link" onClose={() => setLink(null)} />}
    </>
  );
}

const saveAccess = (id: string, next: Pick<Person, 'team' | 'access'>) =>
  attempt(async () => {
    const { setPerson } = get().backend;
    if (setPerson) await setPerson(id, next);
    else useBasil.setState((s) => ({ people: s.people.map((x) => (x.id === id ? { ...x, ...next } : x)) }));
  });

/** What one person can do, changed in one press. Anything finer is behind the last item. */
function AccessMenu({ person: p, onMore }: { person: Person; onMore: () => void }) {
  const preset = presetOf(p.access ?? FULL);
  return (
    <Menu
      end
      label={`What ${p.name} can do`}
      button={
        <>
          {whatTheyDo(p)}
          <Symbol name="down" size={14} />
        </>
      }
    >
      {(close) => (
        <>
          {!isAdmin(p) && !p.off && (
            <ul>
              {PRESETS.map((x) => (
                <MenuItem
                  key={x.id}
                  on={x === preset}
                  onClick={() => {
                    void saveAccess(p.id, { team: p.team ?? 'design', access: x.access });
                    close();
                  }}
                >
                  <span className="two-r">
                    <b>{x.name}</b>
                    <span className="mut">{x.about}</span>
                  </span>
                </MenuItem>
              ))}
            </ul>
          )}
          <ul className={cx(!isAdmin(p) && !p.off && 'last')}>
            <MenuItem onClick={() => (close(), onMore())}>Choose for each part</MenuItem>
          </ul>
        </>
      )}
    </Menu>
  );
}

/** On a Claude link, sharing happens in Claude. What people may do once they are in is chosen here. */
function HowToShare({ onClose }: { onClose: () => void }) {
  const newcomers = useBasil((s) => s.newcomers);
  const preset = presetOf(newcomers?.access ?? FULL);
  return (
    <Sheet label="Invite people" className="who" onClose={onClose}>
      <h2>Invite people</h2>
      <ol className="steps">
        <li>
          <b>Choose what new people can do</b>
          <div className="presets" role="radiogroup" aria-label="What new people can do">
            {PRESETS.map((p) => (
              <button
                type="button"
                key={p.id}
                role="radio"
                aria-checked={p === preset}
                onClick={() => saveAccess(NEWCOMERS, { team: p.id === 'requester' ? 'other' : 'design', access: p.access })}
              >
                <b>{p.name}</b>
                <span className="mut">{p.about}</span>
              </button>
            ))}
          </div>
        </li>
        <li>
          <b>Press Share at the top of this page in Claude</b>
          <span className="mut">Add people by name or email, or share with your whole organization.</span>
        </li>
        <li>
          <b>Send them the link</b>
          <span className="mut">They sign in with their Claude account and appear in this list. You can change their access any time.</span>
        </li>
      </ol>
      <div className="row foot-r">
        <span className="grow" />
        <button type="button" className="btn pri" data-first onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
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
  const save = (change: Pick<Partial<Person>, 'team' | 'access'>) =>
    saveAccess(p.id, { team: p.team ?? 'design', access: p.access ?? FULL, ...change });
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
