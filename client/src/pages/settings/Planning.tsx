// Sprints and tags: how the team sorts its work.
import { useState } from 'react';
import type { Sprint } from '../../../../shared/model.ts';
import { useBasil, useLevel } from '../../data/store.ts';
import { dayMonth, dayOf } from '../../data/time.ts';
import { ensureTag, inOrder } from '../../data/work.ts';
import { compose } from '../../nav.ts';
import { AddLine, IconButton, plural, Tag } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { TagEditor } from '../../parts/pickers.tsx';
import { SprintSheet } from '../../parts/SprintSheet.tsx';
import { Option, Section } from './parts.tsx';

export function Sprints() {
  const sprints = inOrder(useBasil((s) => s.sprints)).toReversed();
  const projects = useBasil((s) => s.projects);
  const tickets = useBasil((s) => s.tickets);
  const mayChange = useLevel('tickets') === 2;
  const [open, setOpen] = useState<Sprint>();
  const today = dayOf();
  const about = (s: Sprint) => {
    const project = projects.find((p) => p.id === s.project)?.name;
    const count = plural(tickets.filter((t) => t.sprint === s.id).length, 'ticket');
    return [s.goal, project, count].filter(Boolean).join(' · ');
  };
  return (
    <Section
      about="A stretch of time with a goal, inside a project or on its own. A ticket only needs one if it helps you plan."
      end={
        mayChange && (
          <button type="button" className="btn pri" onClick={() => compose({ kind: 'sprint' })}>
            New sprint
          </button>
        )
      }
    >
      {sprints.map((s) => (
        <button type="button" className="opt" key={s.id} disabled={!mayChange} onClick={() => setOpen(s)}>
          <span className="grow">
            <b>{s.name}</b>
            <span className="mut">{about(s)}</span>
          </span>
          {s.from <= today && s.to >= today && <span className="state on">Now</span>}
          <span className="mut nw">
            {dayMonth(s.from)} to {dayMonth(s.to)}
          </span>
          <Symbol name="next" size={15} />
        </button>
      ))}
      {!sprints.length && <Option name="No sprints yet" />}
      {open && <SprintSheet sprint={open} onDone={() => setOpen(undefined)} />}
    </Section>
  );
}

export function TagList() {
  const tags = useBasil((s) => s.tags);
  const tickets = useBasil((s) => s.tickets);
  const [editing, setEditing] = useState('');
  return (
    <Section about="Anyone on the team can make, rename, recolour or delete a tag.">
      <ul className="list">
        {tags.map((t) =>
          editing === t.id ? (
            <TagEditor key={t.id} tag={t} onDone={() => setEditing('')} />
          ) : (
            <li key={t.id}>
              <span className="grow">
                <Tag tag={t} />
              </span>
              <span className="mut">{plural(tickets.filter((x) => x.tags?.includes(t.id)).length, 'ticket')}</span>
              <IconButton icon="edit" size={16} label={`Edit ${t.name}`} onClick={() => setEditing(t.id)} />
            </li>
          ),
        )}
      </ul>
      <AddLine placeholder="New tag" onAdd={ensureTag} />
    </Section>
  );
}
