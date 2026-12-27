// Choosing a stage, a person or tags.
import { useState } from 'react';
import { STAGES, stageOf, TEAMS, teamOf, type Size, type TeamId, type Tag as TagDoc, type Who } from '../../../shared/model.ts';
import { isDesigner, usePerson } from '../data/people.ts';
import { SIZES } from '../../../shared/pet.ts';
import { drop, get, patch, put, useBasil, useLevel } from '../data/store.ts';
import { dayMonth, dayOf } from '../data/time.ts';
import {
  addProject,
  addSprint,
  ensureTag,
  inOrder,
  nextSprint,
  placed,
  useTags,
  type Place,
  statusName,
  type Status,
} from '../data/work.ts';
import { toast } from '../nav.ts';
import { Avatar, Avatars, cx, IconButton, plural, ProjectMark, Ring, Tag, Tags, TeamName } from './basics.tsx';
import { Symbol } from './icons.tsx';
import { Menu, MenuItem } from './overlay.tsx';

interface PickerProps<T> {
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}
/** Whether someone has it, and if so, how far it is. */
export const StatusPicker = ({ value, onChange, disabled }: PickerProps<Status>) => (
  <Menu
    disabled={disabled}
    className={`chip in-stage s${STAGES.indexOf(stageOf(value))}`}
    label={`Status: ${statusName(value)}`}
    button={
      <>
        <Ring stage={value} />
        {statusName(value)}
      </>
    }
  >
    {(close) => {
      const row = (id: Status) => (
        <MenuItem key={id} on={id === value} onClick={() => (onChange(id), close())}>
          <Ring stage={id} />
          {statusName(id)}
        </MenuItem>
      );
      return (
        <>
          <ul>{row('waiting')}</ul>
          <h3>Picked up</h3>
          <ul>{STAGES.map((s) => row(s.id))}</ul>
        </>
      );
    }}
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

/** Who a task is for: you, or someone it is sent to. */
export function ForPicker({ value, onChange }: PickerProps<Who>) {
  const people = useBasil((s) => s.people).filter((p) => !p.off);
  const me = useBasil((s) => s.me);
  const person = usePerson();
  const name = (id: Who) => (id === me ? 'Me' : person(id).name);
  return (
    <Menu
      label={`For: ${name(value)}`}
      button={
        <>
          <Avatar who={value} size={20} />
          For {value === me ? 'me' : person(value).first}
        </>
      }
    >
      {(close) => (
        <ul className="scr">
          {[me, ...people.map((p) => p.id).filter((id) => id !== me)].map((id) => (
            <MenuItem key={id} on={id === value} onClick={() => (onChange(id), close())}>
              <Avatar who={id} size={22} />
              {name(id)}
            </MenuItem>
          ))}
        </ul>
      )}
    </Menu>
  );
}

/** How big the work is. It is also how big a meal it makes. */
export const SizePicker = ({ value, onChange, disabled }: { value?: Size; onChange: (v: Size) => void; disabled?: boolean }) => (
  <Menu
    disabled={disabled}
    label={`Size: ${value ? SIZES[value].name : 'not set'}`}
    button={value ? SIZES[value].name : <span className="mut">Not set</span>}
  >
    {(close) => (
      <ul>
        {([1, 2, 3] as const).map((n) => (
          <MenuItem key={n} on={n === value} onClick={() => (onChange(n), close())}>
            {SIZES[n].name}
          </MenuItem>
        ))}
      </ul>
    )}
  </Menu>
);

/** Which team asked for the work. */
export const TeamPicker = ({
  value = 'design',
  onChange,
  label = 'Asked by',
  disabled,
}: Partial<PickerProps<TeamId>> & { onChange: (v: TeamId) => void; label?: string }) => (
  <Menu disabled={disabled} label={`${label}: ${teamOf(value).name}`} button={<TeamName id={value} />}>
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

/** The last line of a menu: making the thing you were looking for, right there. */
function MakeOne({ what, name: suggested = '', onMake }: { what: string; name?: string; onMake: (name: string) => void }) {
  const [name, setName] = useState<string>();
  if (name === undefined)
    return (
      <ul className="last">
        <MenuItem onClick={() => setName(suggested)}>
          <Symbol name="plus" size={16} />
          New {what}
        </MenuItem>
      </ul>
    );
  const ready = !!name.trim();
  return (
    <form
      className="last make-one"
      onSubmit={(e) => {
        e.preventDefault();
        // The menu can be inside another form’s sheet.
        e.stopPropagation();
        if (ready) onMake(name.trim());
      }}
    >
      <input
        autoFocus
        className="q"
        aria-label={`Name of the new ${what}`}
        placeholder={`Name the ${what}`}
        value={name}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setName(e.target.value)}
      />
      <button className="btn sml pri" disabled={!ready}>
        Create
      </button>
    </form>
  );
}

/** The project something is in, if any. A new one can be made from here. */
export function ProjectPicker({ value, onChange, disabled }: PickerProps<string>) {
  const projects = useBasil((s) => s.projects);
  const mayMake = useLevel('tickets') === 2;
  const project = projects.find((p) => p.id === value);
  return (
    <Menu
      disabled={disabled}
      className={cx('chip', !project && 'offer')}
      label={`Project: ${project?.name ?? 'none'}`}
      button={
        <>
          <ProjectMark project={project} />
          <span className="one">{project?.name ?? 'Add project'}</span>
        </>
      }
    >
      {(close) => {
        const pick = (id: string) => (onChange(id), close());
        return (
          <>
            <ul className="scr">
              <MenuItem on={!project} onClick={() => pick('')}>
                <ProjectMark />
                No project
              </MenuItem>
              {projects
                .filter((p) => !p.done || p === project)
                .map((p) => (
                  <MenuItem key={p.id} on={p === project} onClick={() => pick(p.id)}>
                    <ProjectMark project={p} />
                    <span className="one">{p.name}</span>
                  </MenuItem>
                ))}
            </ul>
            {mayMake && (
              <MakeOne
                what="project"
                onMake={(name) => {
                  pick(addProject(name).id);
                  toast(`${name} created`);
                }}
              />
            )}
          </>
        );
      }}
    </Menu>
  );
}

interface PlaceProps {
  value: Place;
  onChange: (v: Place) => void;
  disabled?: boolean;
}
/** The sprint a ticket is in, if any. Offers the sprints of its project and the ones on their own, or every sprint while it has no project. */
export function SprintPicker({ value, onChange, disabled }: PlaceProps) {
  const projects = useBasil((s) => s.projects);
  const sprints = useBasil((s) => s.sprints);
  const mayMake = useLevel('tickets') === 2;
  const sprint = sprints.find((s) => s.id === value.sprint);
  const today = dayOf();
  const offered = inOrder(
    sprints.filter((s) => s === sprint || (s.to >= today && (!s.project || !value.project || s.project === value.project))),
  );
  return (
    <Menu
      disabled={disabled}
      className={cx('chip', !sprint && 'offer')}
      label={`Sprint: ${sprint?.name ?? 'none'}`}
      button={
        <>
          <Symbol name="sprint" size={16} />
          <span className="one">{sprint?.name ?? 'Add sprint'}</span>
        </>
      }
    >
      {(close) => {
        const pick = (id: string) => {
          onChange(placed({ ...value, sprint: id }));
          close();
        };
        return (
          <>
            <ul className="scr">
              <MenuItem on={!sprint} onClick={() => pick('')}>
                <Symbol name="sprint" size={16} />
                No sprint
              </MenuItem>
              {offered.map((s) => {
                const inside = !value.project && projects.find((p) => p.id === s.project);
                return (
                  <MenuItem key={s.id} on={s === sprint} onClick={() => pick(s.id)}>
                    {inside ? <ProjectMark project={inside} /> : <Symbol name="sprint" size={16} />}
                    <span className="one">{inside ? `${inside.name}, ${s.name}` : s.name}</span>
                    <span className="mut">{s.from <= today ? 'Now' : dayMonth(s.from)}</span>
                  </MenuItem>
                );
              })}
            </ul>
            {mayMake && (
              <MakeOne
                what="sprint"
                name={nextSprint(sprints, value.project).name}
                onMake={(name) => {
                  const s = addSprint({ ...nextSprint(sprints, value.project), name });
                  pick(s.id);
                  toast(`${name} created, ${dayMonth(s.from)} to ${dayMonth(s.to)}`);
                }}
              />
            )}
          </>
        );
      }}
    </Menu>
  );
}
/** Both, side by side. A ticket can have either, both or neither. */
export function PlacePicker({ value, onChange, disabled }: PlaceProps) {
  const inside = useBasil((s) => s.sprints.find((x) => x.id === value.sprint)?.project);
  return (
    <>
      <ProjectPicker
        value={value.project}
        disabled={disabled}
        // A sprint of another project stays behind.
        onChange={(project) => onChange({ project, sprint: inside && inside !== project ? '' : value.sprint })}
      />
      <SprintPicker value={value} disabled={disabled} onChange={onChange} />
    </>
  );
}

/** Choosing several people, such as everyone on a project. */
export function PeoplePicker({ value, onChange, disabled }: PickerProps<Who[]>) {
  const people = useBasil((s) => s.people).filter((p) => !p.off);
  const person = usePerson();
  return (
    <Menu
      disabled={disabled}
      label="People on it"
      button={
        value.length ? (
          <Avatars who={value} size={22} />
        ) : (
          <>
            <Symbol name="people" size={16} />
            People
          </>
        )
      }
    >
      {() => (
        <ul className="scr">
          {people.map((p) => (
            <MenuItem
              key={p.id}
              on={value.includes(p.id)}
              onClick={() => onChange(value.includes(p.id) ? value.filter((x) => x !== p.id) : [...value, p.id])}
            >
              <Avatar who={p.id} size={22} />
              {person(p.id).name}
            </MenuItem>
          ))}
        </ul>
      )}
    </Menu>
  );
}

/** Anyone can make, rename, recolour or delete a tag, right where they use it. */
export function TagPicker({ ids = [], onChange, disabled }: { ids?: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const chosen = useTags(ids);
  return (
    <Menu
      disabled={disabled}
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
  const make = (name: string) => {
    onChange([...new Set([...ids, ensureTag(name)])]);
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
          if (isNew) make(query);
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
        {isNew && <MenuItem onClick={() => make(query)}>Create “{query.trim()}”</MenuItem>}
      </ul>
      {!q && <MakeOne key={tags.length} what="tag" onMake={make} />}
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
