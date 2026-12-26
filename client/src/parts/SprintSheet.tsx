// Changing a sprint. New ones are made in Compose.tsx.
import { useState } from 'react';
import type { Sprint } from '../../../shared/model.ts';
import { changeSprint, removeSprint } from '../data/work.ts';
import { toast } from '../nav.ts';
import { DayPicker } from './Calendar.tsx';
import { Sheet } from './overlay.tsx';
import { ProjectPicker } from './pickers.tsx';
import { GrowingText } from './text.tsx';

export function SprintSheet({ sprint, onDone }: { sprint: Sprint; onDone: () => void }) {
  const [draft, setDraft] = useState(sprint);
  const set = (change: Partial<typeof draft>) => setDraft({ ...draft, ...change });
  const ready = !!draft.name.trim() && draft.from <= draft.to;
  const save = () => {
    changeSprint(sprint, { ...draft, name: draft.name.trim(), goal: draft.goal?.trim() ?? '' });
    onDone();
  };
  return (
    <Sheet label="Change sprint" className="comp" onClose={onDone}>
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
        <ProjectPicker value={draft.project ?? ''} onChange={(project) => set({ project })} />
        <DayPicker name="Starts" fixed value={draft.from} onChange={(from) => set({ from })} />
        <span className="mut">to</span>
        <DayPicker name="Ends" fixed value={draft.to} onChange={(to) => set({ to })} />
        {draft.from > draft.to && <span className="red">It ends before it starts.</span>}
      </div>
      <div className="row foot-r">
        <button
          type="button"
          className="ghost red"
          onClick={() => {
            onDone();
            toast(`${sprint.name} deleted. Its tickets are still there.`, 'Undo', removeSprint(sprint));
          }}
        >
          Delete sprint
        </button>
        <span className="grow" />
        <button type="button" className="btn" onClick={onDone}>
          Cancel
        </button>
        <button type="button" className="btn pri" disabled={!ready} onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  );
}
