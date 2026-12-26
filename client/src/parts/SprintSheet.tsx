// Making a sprint, or changing one.
import { useState } from 'react';
import type { Sprint } from '../../../shared/model.ts';
import { patch, useBasil } from '../data/store.ts';
import { addDays, dayOf } from '../data/time.ts';
import { addSprint, inOrder, removeSprint } from '../data/work.ts';
import { toast } from '../nav.ts';
import { DayPicker } from './Calendar.tsx';
import { Sheet } from './overlay.tsx';
import { GrowingText } from './text.tsx';

const TWO_WEEKS = 13;
/** The one after the last: the next number, starting the day after it ends. */
function nextSprint(sprints: Sprint[]) {
  const last = inOrder(sprints).at(-1);
  const from = last && last.to >= dayOf() ? addDays(last.to, 1) : dayOf();
  const number = Math.max(0, ...sprints.map((s) => Number(s.name.match(/\d+/)?.[0] ?? 0))) + 1;
  return { name: `Sprint ${number}`, goal: '', from, to: addDays(from, TWO_WEEKS) };
}

export function SprintSheet({ sprint, onDone }: { sprint?: Sprint; onDone: (made?: string) => void }) {
  const sprints = useBasil((s) => s.sprints);
  const [draft, setDraft] = useState(() => (sprint ? { ...sprint } : nextSprint(sprints)));
  const set = (change: Partial<typeof draft>) => setDraft({ ...draft, ...change });
  const ready = !!draft.name.trim() && draft.from <= draft.to;
  const save = () => {
    const next = { ...draft, name: draft.name.trim(), goal: draft.goal?.trim() ?? '' };
    if (!sprint) return onDone(addSprint(next).id);
    patch('sprints', sprint.id, next);
    onDone();
  };
  return (
    <Sheet label={sprint ? 'Change sprint' : 'New sprint'} className="comp" onClose={() => onDone()}>
      <GrowingText data-first className="c-title" aria-label="Name" value={draft.name} onChange={(e) => set({ name: e.target.value })} />
      <GrowingText
        rows={2}
        className="c-brief"
        aria-label="Goal"
        placeholder="What should be true when it ends?"
        value={draft.goal ?? ''}
        onChange={(e) => set({ goal: e.target.value })}
      />
      <div className="row wrap">
        <DayPicker name="Starts" fixed value={draft.from} onChange={(from) => set({ from })} />
        <span className="mut">to</span>
        <DayPicker name="Ends" fixed value={draft.to} onChange={(to) => set({ to })} />
        {draft.from > draft.to && <span className="red">It ends before it starts.</span>}
      </div>
      <div className="row foot-r">
        {sprint && (
          <button
            type="button"
            className="ghost red"
            onClick={() => {
              onDone();
              toast(`${sprint.name} deleted. Its tickets are in the backlog.`, 'Undo', removeSprint(sprint));
            }}
          >
            Delete sprint
          </button>
        )}
        <span className="grow" />
        <button type="button" className="btn" onClick={() => onDone()}>
          Cancel
        </button>
        <button type="button" className="btn pri" disabled={!ready} onClick={save}>
          {sprint ? 'Save' : 'Create sprint'}
        </button>
      </div>
    </Sheet>
  );
}
