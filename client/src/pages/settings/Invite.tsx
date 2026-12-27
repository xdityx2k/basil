// Bringing people in. On a server you make each person a link. On a Claude link, sharing happens in Claude.
import { useState } from 'react';
import { FULL, PRESETS, presetOf, type Access, type Person, type TeamId } from '../../../../shared/model.ts';
import { NEWCOMERS, useBasil } from '../../data/store.ts';
import { Sheet } from '../../parts/overlay.tsx';
import { TeamPicker } from '../../parts/pickers.tsx';
import { attempt, call } from '../../parts/server.tsx';
import { AccessEditor, Kinds, saveAccess } from './access.tsx';

/** A link made for one person, to be copied and sent. */
export interface InviteLink {
  title: string;
  text: string;
  url: string;
}
interface Props {
  onLink: (link: InviteLink) => void;
  onClose: () => void;
}
export function Invite(props: Props) {
  const onServer = useBasil((s) => s.backend.kind === 'server');
  return onServer ? <MakeLink {...props} /> : <HowToShare onClose={props.onClose} />;
}

/** Other teams ask for work, and designers do it. */
export const newcomer = (access: Access): Pick<Person, 'team' | 'access'> => ({
  team: presetOf(access)?.id === 'requester' ? 'other' : 'design',
  access,
});

function HowToShare({ onClose }: Pick<Props, 'onClose'>) {
  const newcomers = useBasil((s) => s.newcomers);
  return (
    <Sheet label="Invite people" className="who" onClose={onClose}>
      <h2>Invite people</h2>
      <ol className="steps">
        <li>
          <b>Choose what new people can do</b>
          <Kinds
            label="What new people can do"
            access={newcomers?.access ?? FULL}
            onChange={(access) => saveAccess(NEWCOMERS, newcomer(access))}
          />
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

function MakeLink({ onLink, onClose }: Props) {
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
