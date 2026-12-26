// Choosing a stage, a person or tags.
import { useState } from 'react';
import { STAGES, stageOf, TEAMS, teamOf, type TeamId, type StageId, type Tag as TagDoc, type Who } from '../../../shared/model.ts';
import { isDesigner, usePerson } from '../data/people.ts';
import { drop, get, patch, put, useBasil } from '../data/store.ts';
import { ensureTag, useTags } from '../data/work.ts';
import { shortDate } from '../data/time.ts';
import { toast } from '../nav.ts';
import { Avatar, cx, IconButton, plural, Ring, Tag, Tags, TeamName } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { Menu, MenuItem } from './overlay.tsx';

interface PickerProps<T> {
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}
export const StagePicker = ({ value, onChange, disabled }: PickerProps<StageId>) => (
  <Menu
    disabled={disabled}
    label={`Stage: ${stageOf(value).name}`}
    button={
      <>
        <Ring stage={value} />
        {stageOf(value).name}
      </>
    }
  >
    {(close) => (
      <ul>
        {STAGES.map((s) => (
          <MenuItem key={s.id} on={s.id === value} onClick={() => (onChange(s.id), close())}>
            <Ring stage={s.id} />
            {s.name}
          </MenuItem>
        ))}
      </ul>
    )}
  </Menu>
);

export function PersonPicker({ value, onChange, disabled }: PickerProps<Who>) {
  const designers = useBasil((s) => s.people).filter(isDesigner);
  const person = usePerson();
  return (
    <Menu
      disabled={disabled}
      label={`Designer: ${person(value).name}`}
      button={
        <>
          <Avatar who={value} size={20} />
          {person(value).first}
        </>
      }
    >
      {(close) => (
        <ul>
          <MenuItem on={!value} onClick={() => (onChange(''), close())}>
            <Avatar who="" size={22} />
            No one yet
          </MenuItem>
          {designers.map((p) => (
            <MenuItem key={p.id} on={p.id === person(value).id} onClick={() => (onChange(p.id), close())}>
              <Avatar who={p.id} size={22} />
              {person(p.id).name}
            </MenuItem>
          ))}
        </ul>
      )}
    </Menu>
  );
}

/** Which team asked for the work. */
export const TeamPicker = ({
  value = 'design',
  onChange,
  label = 'Asked by',
}: Partial<PickerProps<TeamId>> & { onChange: (v: TeamId) => void; label?: string }) => (
  <Menu label={`${label}: ${teamOf(value).name}`} button={<TeamName id={value} />}>
    {(close) => (
      <>
        <h3>{label}</h3>
        <ul>
          {TEAMS.map((t) => (
            <MenuItem key={t.id} on={t.id === value} onClick={() => (onChange(t.id), close())}>
              <TeamName id={t.id} />
            </MenuItem>
          ))}
        </ul>
      </>
    )}
  </Menu>
);

export const DuePicker = ({ value = '', onChange }: { value?: string; onChange: (v: string) => void }) => (
  <label className="chip due">
    <Symbol name="calendar" size={16} />
    {value ? shortDate(value) : 'Needed by'}
    <input
      type="date"
      aria-label="Needed by"
      value={value}
      onClick={(e) => e.currentTarget.showPicker()}
      onChange={(e) => onChange(e.target.value)}
    />
  </label>
);

/** Anyone can make, rename, recolour or delete a tag, right where they use it. */
export function TagPicker({ ids = [], onChange }: { ids?: string[]; onChange: (ids: string[]) => void }) {
  const chosen = useTags(ids);
  return (
    <Menu
      label="Tags"
      button={
        chosen.length ? (
          <Tags ids={ids} />
        ) : (
          <>
            <Symbol name="tag" size={16} />
            Tags
          </>
        )
      }
    >
      {() => <TagMenu ids={ids} onChange={onChange} />}
    </Menu>
  );
}
function TagMenu({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const tags = useBasil((s) => s.tags);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState('');
  const q = query.trim().toLowerCase();
  const found = tags.filter((t) => t.name.toLowerCase().includes(q));
  const isNew = !!q && !tags.some((t) => t.name.toLowerCase() === q);
  const flip = (id: string) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const make = () => {
    onChange([...new Set([...ids, ensureTag(query)])]);
    setQuery('');
  };
  return (
    <>
      <input
        className="q"
        autoFocus
        placeholder="Find or make a tag"
        aria-label="Find or make a tag"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (isNew) make();
          else if (found[0]) flip(found[0].id);
          setQuery('');
        }}
      />
      <ul className="scr">
        {found.map((t) =>
          editing === t.id ? (
            <TagEditor key={t.id} tag={t} onDone={() => setEditing('')} />
          ) : (
            <li key={t.id} className="row tight">
              <button type="button" className="mi" role="checkbox" aria-checked={ids.includes(t.id)} onClick={() => flip(t.id)}>
                <Tag tag={t} />
                <span className="grow" />
                {ids.includes(t.id) && <Symbol name="check" size={15} weight={2.2} />}
              </button>
              <IconButton icon="edit" size={15} label={`Edit ${t.name}`} onClick={() => setEditing(t.id)} />
            </li>
          ),
        )}
        {isNew && <MenuItem onClick={make}>Create “{query.trim()}”</MenuItem>}
      </ul>
    </>
  );
}

export function TagEditor({ tag, onDone }: { tag: TagDoc; onDone: () => void }) {
  const [name, setName] = useState(tag.name);
  const saveName = () => name.trim() && name.trim() !== tag.name && patch('tags', tag.id, { name: name.trim() });
  const remove = () => {
    const used = get().tickets.filter((t) => t.tags?.includes(tag.id)).length;
    drop('tags', tag.id);
    onDone();
    toast(`${tag.name} deleted${used ? ` from ${plural(used, 'ticket')}` : ''}`, 'Undo', () => put('tags', tag));
  };
  return (
    <li className="tag-ed">
      <input
        className="q"
        aria-label="Tag name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={saveName}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          saveName();
          onDone();
        }}
      />
      <div className="dots">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => (
          <button
            type="button"
            key={c}
            className={cx(`c${c}`, c === tag.c && 'on')}
            aria-label={`Colour ${c + 1}`}
            aria-pressed={c === tag.c}
            onClick={() => patch('tags', tag.id, { c })}
          />
        ))}
      </div>
      <div className="row">
        <button type="button" className="ghost red" onClick={remove}>
          Delete tag
        </button>
        <span className="grow" />
        <button type="button" className="ghost" onClick={onDone}>
          Done
        </button>
      </div>
    </li>
  );
}
