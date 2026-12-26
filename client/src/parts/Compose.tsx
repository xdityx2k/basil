// One place to make anything: a ticket, a private task or a note.
import { useState } from 'react';
import type { StageId } from '../../../shared/model.ts';
import { drop, get } from '../data/store.ts';
import { addTask, makeTicket, readTags } from '../data/work.ts';
import { makeNote } from '../pages/Notes.tsx';
import { go, toast, useUi, type Draft, type Kind } from '../nav.ts';
import { Segments, Switch } from './basics.tsx';
import { Icon } from './icons.tsx';
import { Sheet } from './overlay.tsx';
import { PersonPicker, StagePicker, TagPicker } from './pickers.tsx';
import { GrowingText } from './text.tsx';

const KINDS: { id: Kind; name: string; prompt: string; button: string }[] = [
  { id: 'ticket', name: 'Ticket', prompt: 'What needs designing?', button: 'Create ticket' },
  { id: 'task', name: 'My task', prompt: 'What do you want to do?', button: 'Add task' },
  { id: 'note', name: 'Note', prompt: 'What is it about?', button: 'Start writing' },
];

export function Compose({ draft }: { draft: Draft }) {
  const [kind, setKind] = useState<Kind>(draft.kind ?? 'ticket');
  const [title, setTitle] = useState(draft.title ?? '');
  const [brief, setBrief] = useState('');
  const [tags, setTags] = useState(draft.tags ?? []);
  const [who, setWho] = useState(get().me);
  const [stage, setStage] = useState<StageId>(draft.stage ?? 'brief');
  const [tomato, setTomato] = useState(false);
  const { prompt, button } = KINDS.find((k) => k.id === kind)!;
  const ready = kind === 'note' || !!title.trim();
  const close = () => useUi.setState({ draft: null });

  const save = () => {
    if (!ready) return;
    if (kind === 'note') {
      close();
      return go(`notes/${makeNote(title.trim()).id}`);
    }
    if (kind === 'task') {
      if (!addTask(title, tags)) return;
      toast('Added to your tasks');
    } else {
      const read = readTags(title);
      if (!read.title) return;
      const t = makeTicket({
        title: read.title,
        brief: brief.trim(),
        tags: [...new Set([...tags, ...read.ids])],
        who,
        stage,
        tom: tomato ? 'TOM' : '',
      });
      if (draft.task) drop('tasks', draft.task.id);
      toast(`${t.no} created`, 'Open', () => go(t.id));
    }
    close();
  };

  return (
    <Sheet label="New" className="comp" onClose={close}>
      {!draft.task && <Segments label="What to make" value={kind} options={KINDS} onChange={setKind} />}
      <GrowingText
        data-first
        className="c-title"
        aria-label="Title"
        placeholder={prompt}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          save();
        }}
      />
      {kind === 'ticket' && (
        <GrowingText
          rows={3}
          className="c-brief"
          aria-label="Brief"
          placeholder="Add a brief"
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
        />
      )}
      {kind !== 'note' && (
        <div className="row wrap">
          {kind === 'ticket' && <StagePicker value={stage} onChange={setStage} />}
          {kind === 'ticket' && <PersonPicker value={who} onChange={setWho} />}
          <TagPicker ids={tags} onChange={setTags} />
          {kind === 'ticket' && (
            <label className="chip lbl">
              <Icon name="tomato" size={20} />
              Tomato
              <Switch on={tomato} label="Show in Tomato" onClick={() => setTomato(!tomato)} />
            </label>
          )}
        </div>
      )}
      <div className="row foot-r">
        <span className="grow mut">{kind === 'task' && 'Only you see your tasks.'}</span>
        <button type="button" className="btn" onClick={close}>
          Cancel
        </button>
        <button type="button" className="btn pri" disabled={!ready} onClick={save}>
          {button}
        </button>
      </div>
    </Sheet>
  );
}
