// One place to make anything: a ticket, a private task or a post-it. People from other teams use it to ask for design work.
import { useState } from 'react';
import type { StageId, TeamId, Who } from '../../../shared/model.ts';
import { addItem, MINE, NOTE_SIZE } from '../data/board.ts';
import { drop, useBasil, useLevel } from '../data/store.ts';
import { addTask, makeTicket, readTags } from '../data/work.ts';
import { closeOverlay, go, toast, type Draft, type Kind } from '../nav.ts';
import { Segments, Switch } from './basics.tsx';
import { Icon } from './icons.tsx';
import { Sheet } from './overlay.tsx';
import { DuePicker, PersonPicker, ProjectPicker, SprintPicker, StagePicker, TagPicker, TeamPicker } from './pickers.tsx';
import { GrowingText } from './text.tsx';

const KINDS: { id: Kind; name: string; prompt: string; button: string; about?: string }[] = [
  { id: 'ticket', name: 'Ticket', prompt: 'What needs designing?', button: 'Create ticket' },
  { id: 'task', name: 'My task', prompt: 'What do you want to do?', button: 'Add task', about: 'Only you see your tasks.' },
  { id: 'note', name: 'Post-it', prompt: 'What’s on your mind?', button: 'Add post-it', about: 'It goes on your own board.' },
];
const REQUEST = { prompt: 'What do you need from design?', button: 'Send to design', about: 'A designer picks it up from here.' };

export function Compose({ draft }: { draft: Draft }) {
  const level = useLevel('tickets');
  const me = useBasil((s) => s.me);
  const myTeam = useBasil((s) => s.people.find((p) => p.id === s.me)?.team);
  const isDesigner = level === 2;
  const [kind, setKind] = useState<Kind>(draft.kind ?? (level ? 'ticket' : 'task'));
  const [title, setTitle] = useState(draft.title ?? '');
  const [brief, setBrief] = useState(draft.brief ?? '');
  const [tags, setTags] = useState(draft.tags ?? []);
  // Left alone, a new ticket is yours. This waits in the background from before Basil knows who you are.
  const [chosen, setChosen] = useState<Who>();
  const who = chosen ?? draft.who ?? me;
  const [stage, setStage] = useState<StageId>(draft.stage ?? 'brief');
  const [team, setTeam] = useState<TeamId>();
  const from = team ?? draft.from ?? myTeam ?? 'design';
  const [due, setDue] = useState('');
  const [project, setProject] = useState(draft.project ?? '');
  const [sprint, setSprint] = useState(draft.sprint ?? '');
  const [tomato, setTomato] = useState(false);

  const isTicket = kind === 'ticket';
  const { prompt, button, about } = isTicket && !isDesigner ? { ...REQUEST } : KINDS.find((k) => k.id === kind)!;
  const ready = !!title.trim();

  const saveTicket = () => {
    const read = isDesigner ? readTags(title) : { title: title.trim(), ids: [] };
    if (!read.title) return;
    const common = { title: read.title, brief: brief.trim(), from, due };
    const t = makeTicket(
      isDesigner
        ? { ...common, tags: [...new Set([...tags, ...read.ids])], who, stage, project, sprint, tom: tomato ? 'TOM' : '' }
        : common,
    );
    if (draft.task) drop('tasks', draft.task.id);
    toast(isDesigner ? `${t.no} created` : 'Sent to the design team', 'Open', () => go(t.id));
  };
  const save = () => {
    if (!ready) return;
    if (isTicket) saveTicket();
    else if (kind === 'task') {
      addTask(title, tags);
      toast('Added to your tasks');
    } else {
      const note = addItem(MINE, { kind: 'note', text: title.trim(), ...NOTE_SIZE });
      toast('Added to your board', 'Open', () => go(`notes/${note.id}`));
    }
    closeOverlay();
  };

  return (
    <Sheet label="New" className="comp" glass onClose={closeOverlay}>
      {!draft.task && (
        <Segments label="What to make" value={kind} options={level ? KINDS : KINDS.filter((k) => k.id !== 'ticket')} onChange={setKind} />
      )}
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
      {isTicket && (
        <GrowingText
          rows={3}
          className="c-brief"
          aria-label="Brief"
          placeholder={isDesigner ? 'Add a brief' : 'Who is it for, and what should it do for them?'}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
        />
      )}
      {kind !== 'note' && (
        <div className="row wrap">
          {isTicket && isDesigner && draft.stage && <StagePicker value={stage} onChange={setStage} />}
          {isTicket && isDesigner && <ProjectPicker value={project} onChange={setProject} />}
          {isTicket && isDesigner && <SprintPicker value={sprint} onChange={setSprint} />}
          {isTicket && isDesigner && <PersonPicker value={who} onChange={setChosen} />}
          {isTicket && <TeamPicker value={from} onChange={setTeam} />}
          {isTicket && <DuePicker value={due} onChange={setDue} />}
          {isDesigner && <TagPicker ids={tags} onChange={setTags} />}
          {isTicket && isDesigner && (
            <label className="chip lbl">
              <Icon name="tomato" size={20} />
              Tomato
              <Switch on={tomato} label="Show in Tomato" onClick={() => setTomato(!tomato)} />
            </label>
          )}
        </div>
      )}
      <div className="row foot-r">
        <span className="grow mut">{about}</span>
        <button type="button" className="btn" onClick={closeOverlay}>
          Cancel
        </button>
        <button type="button" className="btn pri" disabled={!ready} onClick={save}>
          {button}
        </button>
      </div>
    </Sheet>
  );
}
