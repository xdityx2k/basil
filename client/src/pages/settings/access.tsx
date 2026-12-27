// Choosing what someone may do: a ready-made kind of access, or a level for each part of Basil.
import { AREAS, FULL, LEVELS, PRESETS, presetOf, type Access, type Person } from '../../../../shared/model.ts';
import { get, useBasil } from '../../data/store.ts';
import { cx, Segments } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Menu, MenuItem } from '../../parts/overlay.tsx';
import { attempt } from '../../parts/server.tsx';

export const isAdmin = (p: Person) => p.role === 'admin';
export const whatTheyDo = (p: Person) =>
  p.off ? 'Can’t sign in' : isAdmin(p) ? 'Super admin' : (presetOf(p.access ?? FULL)?.name ?? 'Own mix of access');

export const saveAccess = (id: string, next: Pick<Person, 'team' | 'access'>) =>
  attempt(async () => {
    const { setPerson } = get().backend;
    if (setPerson) await setPerson(id, next);
    else useBasil.setState((s) => ({ people: s.people.map((x) => (x.id === id ? { ...x, ...next } : x)) }));
  });

/** What one person can do, changed in one press. Anything finer is behind the last item. */
export function AccessMenu({ person: p, onMore }: { person: Person; onMore: () => void }) {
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

interface KindsProps {
  label: string;
  access: Access;
  onChange: (a: Access) => void;
}
/** The ready-made kinds of access. */
export const Kinds = ({ label, access, onChange }: KindsProps) => (
  <div className="presets" role="radiogroup" aria-label={label}>
    {PRESETS.map((p) => (
      <button type="button" key={p.id} role="radio" aria-checked={p === presetOf(access)} onClick={() => onChange(p.access)}>
        <b>{p.name}</b>
        <span className="mut">{p.about}</span>
      </button>
    ))}
  </div>
);
/** The kinds, and under them the exact level for each part of Basil. */
export function AccessEditor({ access, onChange }: { access: Access; onChange: (a: Access) => void }) {
  return (
    <>
      <Kinds label="Kind of access" access={access} onChange={onChange} />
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
