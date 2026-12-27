// Everything about one person's access, for super admins.
import { FULL, type Person } from '../../../../shared/model.ts';
import { usePerson } from '../../data/people.ts';
import { useBasil } from '../../data/store.ts';
import { Avatar, Segments } from '../../parts/basics.tsx';
import { Sheet } from '../../parts/overlay.tsx';
import { TeamPicker } from '../../parts/pickers.tsx';
import { attempt, call } from '../../parts/server.tsx';
import { AccessEditor, isAdmin, saveAccess, whatTheyDo } from './access.tsx';
import type { InviteLink } from './Invite.tsx';

interface Props {
  person: Person;
  onLink: (link: InviteLink) => void;
  onClose: () => void;
}
export function PersonSheet({ person: p, onLink, onClose }: Props) {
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
