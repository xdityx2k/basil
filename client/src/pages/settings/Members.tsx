// Everyone who uses Basil. Super admins find someone here, and change their team and what they can do.
import { useState } from 'react';
import { teamOf, type Person } from '../../../../shared/model.ts';
import { usePerson } from '../../data/people.ts';
import { useBasil } from '../../data/store.ts';
import { Avatar, cx, plural } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { TeamPicker } from '../../parts/pickers.tsx';
import { CopySheet } from '../../parts/server.tsx';
import { AccessMenu, saveAccess, whatTheyDo } from './access.tsx';
import { Invite, type InviteLink } from './Invite.tsx';
import { PersonSheet } from './PersonSheet.tsx';
import { Section } from './parts.tsx';
import { FULL } from '../../../../shared/model.ts';

export function Members() {
  const { people, me, admin } = useBasil();
  const person = usePerson();
  const [words, setWords] = useState('');
  const [opened, setOpened] = useState('');
  const [inviting, setInviting] = useState(false);
  const [link, setLink] = useState<InviteLink>();
  const current = people.find((p) => p.id === opened);
  const looksFor = words.trim().toLowerCase();
  const found = people.filter((p) => `${person(p.id).name} ${p.email ?? ''} ${teamOf(p.team).name}`.toLowerCase().includes(looksFor));
  // Your own role is known, also where the list of people doesn't say it.
  const roleOf = (p: Person) => whatTheyDo(p.id === me && admin ? { ...p, role: 'admin' } : p);
  return (
    <Section
      title={plural(people.filter((p) => !p.off).length, 'person', 'people')}
      end={
        <>
          <label className="lookup">
            <Symbol name="search" size={16} />
            <input placeholder="Find someone" aria-label="Find someone" value={words} onChange={(e) => setWords(e.target.value)} />
          </label>
          {admin && (
            <button type="button" className="btn pri" onClick={() => setInviting(true)}>
              Invite
            </button>
          )}
        </>
      }
    >
      <ul className="members">
        {found.map((p) => {
          const mayEdit = admin && p.id !== me;
          return (
            <li key={p.id} className={cx(p.off && 'off')}>
              <Avatar who={p.id} size={36} />
              <span className="grow">
                <b className="one">
                  {person(p.id).name}
                  {p.id === me && <span className="mut"> You</span>}
                </b>
                {p.email && <span className="mut one">{p.email}</span>}
              </span>
              <span>
                {mayEdit ? (
                  <TeamPicker label="Team" value={p.team} onChange={(team) => saveAccess(p.id, { team, access: p.access ?? FULL })} />
                ) : (
                  <span className="mut">{teamOf(p.team).name}</span>
                )}
              </span>
              <span>{mayEdit ? <AccessMenu person={p} onMore={() => setOpened(p.id)} /> : <span className="mut">{roleOf(p)}</span>}</span>
            </li>
          );
        })}
        {!found.length && <li className="mut">Nobody by that name.</li>}
      </ul>
      {current && <PersonSheet person={current} onLink={setLink} onClose={() => setOpened('')} />}
      {inviting && <Invite onLink={setLink} onClose={() => setInviting(false)} />}
      {link && <CopySheet title={link.title} text={link.text} value={link.url} what="Link" onClose={() => setLink(undefined)} />}
    </Section>
  );
}
