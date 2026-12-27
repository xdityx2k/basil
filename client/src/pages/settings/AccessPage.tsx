// What each kind of person can do, side by side, and which kind new people are.
import { AREAS, FULL, LEVELS, PRESETS } from '../../../../shared/model.ts';
import { NEWCOMERS, useBasil } from '../../data/store.ts';
import { cx } from '../../parts/basics.tsx';
import { Kinds, saveAccess } from './access.tsx';
import { newcomer } from './Invite.tsx';
import { Section } from './parts.tsx';

export function AccessPage() {
  const onServer = useBasil((s) => s.backend.kind === 'server');
  const newcomers = useBasil((s) => s.newcomers);
  return (
    <>
      {!onServer && (
        <Section title="New people start as" about="Anyone you share this link with. You can change it for each person in Members.">
          <Kinds
            label="New people start as"
            access={newcomers?.access ?? FULL}
            onChange={(access) => saveAccess(NEWCOMERS, newcomer(access))}
          />
        </Section>
      )}
      <Section
        title="Kinds of access"
        about={
          onServer
            ? 'You pick one when you invite someone, and can change it later in Members. The server enforces it.'
            : 'On this link, access changes what Basil shows people. On your own server, the server enforces it too.'
        }
      >
        <table className="kinds">
          <thead>
            <tr>
              <td />
              {PRESETS.map((p) => (
                <th key={p.id} scope="col">
                  {p.name}
                </th>
              ))}
              <th scope="col">Super admin</th>
            </tr>
          </thead>
          <tbody>
            {AREAS.map((a) => (
              <tr key={a.id}>
                <th scope="row">
                  {a.name}
                  <span className="mut">{a.about}</span>
                </th>
                {PRESETS.map((p) => (
                  <Level key={p.id} level={p.access[a.id]} />
                ))}
                <Level level={2} />
              </tr>
            ))}
            <tr>
              <th scope="row">
                Admin settings
                <span className="mut">People, access, agents and apps</span>
              </th>
              {PRESETS.map((p) => (
                <Level key={p.id} level={0} />
              ))}
              <Level level={2} />
            </tr>
          </tbody>
        </table>
      </Section>
    </>
  );
}
const Level = ({ level }: { level: number }) => <td className={cx(`level-${level}`)}>{LEVELS[level]}</td>;
