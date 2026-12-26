// One place to make anything. A ticket stands on its own: a project or a sprint is made the same way, and only when it helps.
import { useState } from 'react';
import type { StageId, TeamId, Who } from '../../../shared/model.ts';
import { addItem, MINE, NOTE_SIZE } from '../data/board.ts';
import { drop, get, useBasil, useLevel } from '../data/store.ts';
import { addProject, addSprint, addTask, makeTicket, nextSprint, placed, readTags } from '../data/work.ts';
import { closeOverlay, go, toast, type Draft, type Kind } from '../nav.ts';
import { Segments, Switch } from './basics.tsx';
import { DayPicker } from './Calendar.tsx';
import { Icon } from './icons.tsx';
import { Sheet } from './overlay.tsx';
import { DuePicker, PeoplePicker, PersonPicker, PlacePicker, ProjectPicker, StagePicker, TagPicker, TeamPicker } from './pickers.tsx';
import { GrowingText } from './text.tsx';
import { showSprint } from '../pages/Tickets.tsx';

interface KindOf {
  id: Kind;
  name: string;
  prompt: string;
  /** What to ask for under the title, for the kinds that have more to say. */
  more?: string;
  button: string;
  about?: string;
}
const KINDS: KindOf[] = [
  { id: 'ticket', name: 'Ticket', prompt: 'What needs designing?', more: 'Add a brief', button: 'Create ticket' },
  { id: 'task', name: 'My task', prompt: 'What do you want to do?', button: 'Add task', about: 'Only you see your tasks.' },
  { id: 'note', name: 'Post-it', prompt: 'What’s on your mind?', button: 'Add post-it', about: 'It goes on your own board.' },
  {
    id: 'project',
    name: 'Project',
    prompt: 'What is the team making?',
    more: 'What is it for?',
    button: 'Create project',
    about: 'It holds sprints and tickets.',
  },
  {
    id: 'sprint',
    name: 'Sprint',
    prompt: 'Sprint name',
    more: 'What should be true when it ends?',
    button: 'Create sprint',
    about: 'Tickets to finish by a date, in a project or on their own.',
  },
];
const REQUEST: KindOf = {
  id: 'ticket',
  name: 'Ticket',
  prompt: 'What do you need from design?',
  more: 'Who is it for, and what should it do for them?',
  button: 'Send to design',
  about: 'A designer picks it up from here.',
};
/** What each level of access to tickets may make. */
const MAY_MAKE: Kind[][] = [
  ['task', 'note'],
  ['ticket', 'task', 'note'],
  ['ticket', 'task', 'note', 'project', 'sprint'],
];

export function Compose({ draft }: { draft: Draft }) {
  const level = useLevel('tickets');
  const me = useBasil((s) => s.me);
  const myTeam = useBasil((s) => s.people.find((p) => p.id === s.me)?.team);
  const isDesigner = level === 2;
  const [kind, setKind] = useState<Kind>(draft.kind ?? (level ? 'ticket' : 'task'));
  const [title, setTitle] = useState(draft.title ?? '');
  const [text, setText] = useState(draft.brief ?? '');
  const [tags, setTags] = useState(draft.tags ?? []);
  // Left alone, a new ticket is yours. This waits in the background from before Basil knows who you are.
  const [chosen, setChosen] = useState<Who>();
  const who = chosen ?? draft.who ?? me;
  const [stage, setStage] = useState<StageId>(draft.stage ?? 'brief');
  const [team, setTeam] = useState<TeamId>();
  const from = team ?? draft.from ?? myTeam ?? 'design';
  const [due, setDue] = useState('');
  const [place, setPlace] = useState(() => placed({ project: draft.project ?? '', sprint: draft.sprint ?? '' }));
  const [tomato, setTomato] = useState(false);
  const [people, setPeople] = useState<Who[]>();
  const coming = nextSprint(
    useBasil((s) => s.sprints),
    place.project,
  );
  const [dates, setDates] = useState<{ from: string; to: string }>();
  const days = dates ?? { from: coming.from, to: coming.to };

  const { prompt, more, button, about } = kind === 'ticket' && !isDesigner ? REQUEST : KINDS.find((k) => k.id === kind)!;
  // A sprint already has a name.
  const name = title.trim() || (kind === 'sprint' ? coming.name : '');
  const backwards = kind === 'sprint' && days.from > days.to;
  const ready = !!name && !backwards;

  const saveTicket = () => {
    const read = isDesigner ? readTags(name) : { title: name, ids: [] };
    if (!read.title) return;
    const common = { title: read.title, brief: text.trim(), from, due };
    const t = makeTicket(
      isDesigner ? { ...common, tags: [...new Set([...tags, ...read.ids])], who, stage, ...place, tom: tomato ? 'TOM' : '' } : common,
    );
    if (draft.task) drop('tasks', draft.task.id);
    toast(isDesigner ? `${t.no} created` : 'Sent to the design team', 'Open', () => go(t.id));
  };
  const make: Record<Kind, () => void> = {
    ticket: saveTicket,
    task() {
      addTask(name, tags);
      toast('Added to your tasks');
    },
    note() {
      const note = addItem(MINE, { kind: 'note', text: name, ...NOTE_SIZE });
      toast('Added to your board', 'Open', () => go(`notes/${note.id}`));
    },
    project() {
      const p = addProject(name, { about: text.trim(), due, team: people ?? [get().me] });
      go(`projects/${p.id}`);
    },
    sprint() {
      showSprint(addSprint({ name, goal: text.trim(), project: place.project, ...days }).id);
    },
  };
  const save = () => {
    if (!ready) return;
    make[kind]();
    closeOverlay();
  };

  const chips: Partial<Record<Kind, React.ReactNode>> = {
    ticket: (
      <>
        {isDesigner && draft.stage && <StagePicker value={stage} onChange={setStage} />}
        {isDesigner && <PersonPicker value={who} onChange={setChosen} />}
        <TeamPicker value={from} onChange={setTeam} />
        <DuePicker value={due} onChange={setDue} />
        {isDesigner && (
          <>
            <TagPicker ids={tags} onChange={setTags} />
            <label className="chip lbl">
              <Icon name="tomato" size={20} />
              Tomato
              <Switch on={tomato} label="Show in Tomato" onClick={() => setTomato(!tomato)} />
            </label>
            <PlacePicker value={place} onChange={setPlace} />
          </>
        )}
      </>
    ),
    task: isDesigner && <TagPicker ids={tags} onChange={setTags} />,
    project: (
      <>
        <PeoplePicker value={people ?? [me]} onChange={setPeople} />
        <DuePicker value={due} onChange={setDue} />
      </>
    ),
    sprint: (
      <>
        <ProjectPicker value={place.project} onChange={(project) => setPlace({ project, sprint: '' })} />
        <DayPicker name="Starts" fixed value={days.from} onChange={(from) => setDates({ ...days, from })} />
        <span className="mut">to</span>
        <DayPicker name="Ends" fixed value={days.to} onChange={(to) => setDates({ ...days, to })} />
        {backwards && <span className="red">It ends before it starts.</span>}
      </>
    ),
  };

  return (
    <Sheet label="New" className="comp" glass onClose={closeOverlay}>
      {!draft.task && (
        <Segments label="What to make" value={kind} options={KINDS.filter((k) => MAY_MAKE[level]!.includes(k.id))} onChange={setKind} />
      )}
      <GrowingText
        data-first
        className="c-title"
        aria-label="Title"
        placeholder={kind === 'sprint' ? coming.name : prompt}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          save();
        }}
      />
      {more && (
        <GrowingText
          rows={3}
          className="c-brief"
          aria-label={kind === 'ticket' ? 'Brief' : more}
          placeholder={more}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      {chips[kind] && <div className="row wrap">{chips[kind]}</div>}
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
