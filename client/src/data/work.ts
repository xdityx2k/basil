// What tickets, rounds, feedback, tags and tasks mean to each other, and the actions that touch more than one of them.
import { useMemo } from 'react';
import {
  figmaRef,
  movedTo,
  pickedAt,
  stageOf,
  type Comment,
  type Feedback,
  type Health,
  type Message,
  type Project,
  type Round,
  type Sprint,
  type StageId,
  type Tag,
  type Task,
  type Ticket,
  type Who,
} from '../../../shared/model.ts';
import { drop, Friendly, get, patch, put, useBasil } from './store.ts';
import { addDays, dayOf, now } from './time.ts';
import { withThumb } from './pictures.ts';

export const newId = (prefix: string) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* Looking things up. Each index is built once and reused until its list changes. */
export function indexed<T, R>(build: (list: T[]) => R) {
  let last: T[] | undefined;
  let out: R;
  return (list: T[]) => {
    if (list !== last) {
      out = build(list);
      last = list;
    }
    return out;
  };
}
const oldestFirst = (a: { at: string; id: string }, b: { at: string; id: string }) =>
  a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1;
const roundIndex = indexed((rounds: Round[]) => Map.groupBy([...rounds].sort(oldestFirst), (r) => r.t));
const feedbackIndex = indexed((all: Feedback[]) => Map.groupBy([...all].sort(oldestFirst), (f) => f.r));
const tagIndex = indexed((tags: Tag[]) => new Map(tags.map((t) => [t.id, t])));
const commentIndex = indexed((all: Comment[]) => Map.groupBy([...all].sort(oldestFirst), (c) => c.t));
const NONE: never[] = [];

export const roundsOf = (ticket: string): Round[] => roundIndex(get().rounds).get(ticket) ?? NONE;
export const feedbackOf = (round: string): Feedback[] => feedbackIndex(get().feedback).get(round) ?? NONE;
export const useTicket = (id: string) => useBasil((s) => s.tickets.find((t) => t.id === id));
export const useRounds = (ticket: string): Round[] => useBasil((s) => roundIndex(s.rounds).get(ticket) ?? NONE);
export const useFeedback = (round: string): Feedback[] => useBasil((s) => feedbackIndex(s.feedback).get(round) ?? NONE);
export function useTags(ids: string[] = NONE) {
  const tags = useBasil((s) => tagIndex(s.tags));
  return ids.map((id) => tags.get(id)).filter((t): t is Tag => !!t);
}
/** What was said on a ticket or a project, oldest first. */
export const useComments = (on: string): Comment[] => useBasil((s) => commentIndex(s.comments).get(on) ?? NONE);
export const useProject = (id?: string) => useBasil((s) => s.projects.find((p) => p.id === id));
export const coverOf = (rounds: Round[]) => rounds.findLast((r) => r.img);

export interface Decision {
  round: Round;
  ticket: Ticket;
  n: number;
  next: Round | null;
  outcome: 'happened' | 'making' | 'waiting';
}
/** A decision has happened once a design followed it. Until then it depends on whether someone is designing. */
const outcomeOf = (round: Round, next: Round | null, { stage }: Ticket): Decision['outcome'] =>
  next || round.status === 'approved' || stage === 'done' ? 'happened' : stage === 'explore' || stage === 'refine' ? 'making' : 'waiting';

export function useDecisions(ticket?: string): Decision[] {
  const rounds = useBasil((s) => s.rounds);
  const tickets = useBasil((s) => s.tickets);
  return useMemo(() => {
    const byId = new Map(tickets.map((t) => [t.id, t]));
    return rounds
      .filter((r) => r.dec && (!ticket || r.t === ticket))
      .flatMap((r) => {
        const t = byId.get(r.t);
        const all = roundIndex(rounds).get(r.t) ?? NONE;
        const i = all.indexOf(r);
        const next = all.find((x) => x.id === r.pick) ?? all[i + 1] ?? null;
        return t ? [{ round: r, ticket: t, n: i + 1, next, outcome: outcomeOf(r, next, t) }] : [];
      })
      .sort((a, b) => oldestFirst(b.round, a.round));
  }, [rounds, tickets, ticket]);
}

/** What came of a round. `changed` ones led to the next. */
export type Standing = 'changed' | 'asked' | 'open' | 'approved';
export function standingOf(r: Round, latest: boolean, feedback: Feedback[]): { state: Standing; words: string } {
  if (!latest) return { state: 'changed', words: r.word || 'Changed' };
  if (r.status === 'approved') return { state: 'approved', words: 'Approved' };
  if (r.status === 'changes') return { state: 'asked', words: 'Changes asked' };
  const open = feedback.filter((f) => f.ok == null && !f.re).length;
  if (open) return { state: 'open', words: `${open} to decide` };
  return { state: 'open', words: feedback.length ? 'All decided' : 'Waiting for feedback' };
}

/** The tickets whose newest design is waiting for someone to decide. */
export function useUndecided() {
  const tickets = useBasil((s) => s.tickets);
  const rounds = useBasil((s) => s.rounds);
  const feedback = useBasil((s) => s.feedback);
  return useMemo(
    () =>
      tickets.flatMap((ticket) => {
        const round = roundIndex(rounds).get(ticket.id)?.at(-1);
        if (!round || round.dec || ticket.stage === 'done') return [];
        const { state, words } = standingOf(round, true, feedbackIndex(feedback).get(round.id) ?? NONE);
        return state === 'open' ? [{ ticket, round, words }] : [];
      }),
    [tickets, rounds, feedback],
  );
}

/* Projects, sprints and how the work is going */
export const addProject = (name: string, more: Partial<Project> = {}) =>
  put('projects', {
    about: '',
    c: TAG_COLOURS[get().projects.length % TAG_COLOURS.length]!,
    team: [get().me],
    due: '',
    ...more,
    name,
    id: newId('p'),
    at: now(),
    by: get().me,
  });
/** Removes a project. Its sprints and tickets stay, on their own. */
export function removeProject(p: Project) {
  const tickets = get().tickets.filter((t) => t.project === p.id);
  const sprints = get().sprints.filter((s) => s.project === p.id);
  const moveTo = (project: string) => {
    sprints.forEach((s) => patch('sprints', s.id, { project }));
    tickets.forEach((t) => patch('tickets', t.id, { project }));
  };
  moveTo('');
  drop('projects', p.id);
  return () => {
    put('projects', p);
    moveTo(p.id);
  };
}
/** Where a ticket is. Both can be empty. */
export interface Place {
  project: string;
  sprint: string;
}
/** The nearest place that makes sense: a sprint inside a project brings its project along. */
export function placed({ project, sprint }: Place, sprints = get().sprints): Place {
  const inside = sprints.find((s) => s.id === sprint)?.project;
  return { project: inside || project, sprint };
}
/** Moves a sprint into a project, or out of one, with its tickets. */
export function changeSprint(s: Sprint, change: Partial<Sprint>) {
  patch('sprints', s.id, change);
  const { project } = change;
  if (project === undefined || project === (s.project ?? '')) return;
  for (const t of get().tickets) if (t.sprint === s.id) patch('tickets', t.id, { project });
}
export const addSprint = (s: Omit<Sprint, 'id'>) => put('sprints', { ...s, id: newId('s') });
export function removeSprint(s: Sprint) {
  const tickets = get().tickets.filter((t) => t.sprint === s.id);
  tickets.forEach((t) => patch('tickets', t.id, { sprint: '' }));
  drop('sprints', s.id);
  return () => {
    put('sprints', s);
    tickets.forEach((t) => patch('tickets', t.id, { sprint: s.id }));
  };
}
export const inOrder = (sprints: Sprint[]) => sprints.toSorted((a, b) => (a.from < b.from ? -1 : 1));
const TWO_WEEKS = 13;
export const sprintsIn = (sprints: Sprint[], project = '') => inOrder(sprints.filter((s) => (s.project ?? '') === project));
/** What the sprint after the last one in the same place would be: the next number, starting the day after it ends. */
export function nextSprint(all: Sprint[], project = ''): Omit<Sprint, 'id'> {
  const sprints = sprintsIn(all, project);
  const last = sprints.at(-1);
  const from = last && last.to >= dayOf() ? addDays(last.to, 1) : dayOf();
  const number = Math.max(0, ...sprints.map((s) => Number(s.name.match(/\d+/)?.[0] ?? 0))) + 1;
  return { name: `Sprint ${number}`, project, from, to: addDays(from, TWO_WEEKS) };
}
/** Every sprint that is going on, the one that ends first at the front. */
export const sprintsNow = (sprints: Sprint[], day = dayOf()) =>
  sprints.filter((s) => s.from <= day && s.to >= day).sort((a, b) => (a.to < b.to ? -1 : 1));

export interface Going {
  health: Health;
  /** The update that says so. Without one, it follows from the date it was needed by. */
  update?: Comment;
}
/** How a ticket or a project is going: what someone last said about it, unless its date has passed since. */
export function goingOf(due: string | undefined, comments: Comment[]): Going | null {
  const update = comments.findLast((c) => c.health);
  const late = !!due && due < dayOf();
  if (update && !(late && update.health === 'good')) return { health: update.health!, update };
  return late ? { health: 'risk' } : null;
}
export function useGoing() {
  const comments = useBasil((s) => s.comments);
  return (work: Pick<Ticket, 'id' | 'due'>) => goingOf(work.due, commentIndex(comments).get(work.id) ?? NONE);
}

/* Tickets */
export function makeTicket({ status = 'waiting', ...t }: Partial<Omit<Ticket, 'stage' | 'picked'>> & { title: string; status?: Status }) {
  const no = `DSN-${Math.max(0, ...get().tickets.map((x) => Number(x.no.replace(/\D/g, '')) || 0)) + 1}`;
  const { me } = get();
  const at = now();
  const stage = status === 'waiting' ? 'brief' : status;
  return put('tickets', {
    who: '',
    picked: status === 'waiting' ? null : at,
    stage,
    log: stage === 'brief' ? [] : [{ s: stage, at }],
    from: 'design',
    due: '',
    brief: '',
    tags: [],
    project: '',
    sprint: '',
    tom: '',
    open: [],
    ...t,
    id: newId('dsn-'),
    no,
    at,
    by: me,
  });
}
/** Puts a ticket back where it was before a move or a hand-over. */
const restore = (t: Ticket) => () => patch('tickets', t.id, { stage: t.stage, who: t.who, picked: pickedAt(t) || null, log: t.log ?? [] });
/* These change who has a ticket or where it is, and return a way to undo that. */
export function moveTicket(t: Ticket, stage: StageId) {
  patch('tickets', t.id, movedTo(t, stage, get().me, now()));
  return restore(t);
}
/** Where a ticket is, as people say it: it waits for someone, or it is in a stage. */
export type Status = StageId | 'waiting';
export const statusOf = (t: Ticket): Status => (isWaiting(t) ? 'waiting' : t.stage);
export const statusName = (s: Status) => (s === 'waiting' ? 'Not picked up' : stageOf(s).name);
export function setStatus(t: Ticket, status: Status) {
  if (status !== 'waiting') moveTicket(t, status);
  if (status === 'waiting') patch('tickets', t.id, { picked: null });
  else if (status === 'brief' && !pickedAt(t)) pickUp(t);
  return restore(t);
}
export function pickUp(t: Ticket) {
  patch('tickets', t.id, { who: get().me, picked: now() });
  return restore(t);
}
/** A new designer has to pick it up themselves. */
export function handTo(t: Ticket, who: Who) {
  patch('tickets', t.id, { who, picked: null });
  return restore(t);
}
/** The last time it changed stage, or was picked up. */
export const stageSince = (t: Ticket) => t.log?.at(-1)?.at || pickedAt(t) || t.at;
export const isActive = (t: Ticket) => !!pickedAt(t) && t.stage !== 'done';
export const isWaiting = (t: Ticket) => !pickedAt(t) && t.stage !== 'done';

/** Removes a ticket with its rounds and feedback, and returns a way to bring everything back. */
export function removeTicket(t: Ticket) {
  const rounds = roundsOf(t.id);
  const feedback = get().feedback.filter((f) => f.t === t.id);
  const comments = get().comments.filter((c) => c.t === t.id && c.who === get().me);
  comments.forEach((c) => drop('comments', c.id));
  feedback.forEach((f) => drop('feedback', f.id));
  rounds.forEach((r) => drop('rounds', r.id));
  drop('tickets', t.id);
  return () => {
    put('tickets', t);
    rounds.forEach((r) => put('rounds', r));
    feedback.forEach((f) => put('feedback', f));
    comments.forEach((c) => put('comments', c));
  };
}

/* Rounds and feedback */
export function addRound(ticket: string, more: Partial<Round> = {}) {
  const r = put('rounds', {
    title: `Revision ${roundsOf(ticket).length + 1}`,
    what: '',
    img: '',
    ...more,
    id: newId('r'),
    t: ticket,
    at: now(),
    by: get().me,
  });
  const t = get().tickets.find((x) => x.id === ticket);
  if (t && t.stage !== 'feedback') moveTicket(t, 'feedback');
  return r;
}
export const addFeedback = (r: Round, text: string, more: Partial<Feedback> = {}) =>
  put('feedback', { who: get().me, src: 'review', ok: null, did: '', ...more, id: newId('f'), t: r.t, r: r.id, text, at: now() });

/** Saves what a Figma frame shows right now, with its comments, as feedback on a round. Running it again only adds what is new. */
export async function captureFigma(r: Round, { picture = true } = {}) {
  const ref = figmaRef(r.figma);
  const read = get().backend.figma;
  if (!ref || !read) throw new Friendly('That isn’t a link to a Figma frame. In Figma, select the frame and copy its link.');
  const got = await read(ref, { picture, comments: true });
  if (got.img) patch('rounds', r.id, { ...(await withThumb(got.img)), w: got.w ?? null, h: got.h ?? null, wide: '' });
  const idOf = (comment: string) => `fig-${r.id}-${comment}`;
  let added = 0;
  for (const c of got.comments) {
    const { feedback } = get();
    const old = feedback.find((f) => f.id === idOf(c.id));
    if (old) {
      if (old.text !== c.text) patch('feedback', old.id, { text: c.text });
      continue;
    }
    // The same comment stays with the round it was first made on.
    if (feedback.some((f) => f.t === r.t && f.src === 'Figma' && f.id.endsWith(`-${c.id}`))) continue;
    put('feedback', {
      id: idOf(c.id),
      t: r.t,
      r: r.id,
      who: c.who,
      src: 'Figma',
      text: c.text,
      at: c.at,
      ok: null,
      did: '',
      ...(c.x != null && { x: c.x, y: c.y }),
      ...(c.re && { re: idOf(c.re) }),
    });
    if (!c.re) added++;
  }
  return added;
}

/* Tags and tasks */
const TAG_COLOURS = [3, 7, 4, 5, 2, 6, 1];
export function ensureTag(raw: string) {
  const name = raw.trim();
  const { tags } = get();
  const old = tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
  return (old ?? put('tags', { id: newId('t'), name, c: TAG_COLOURS[tags.length % TAG_COLOURS.length]! })).id;
}
/** "Haptics on send #motion" is a title and a tag. */
export function readTags(raw: string) {
  const ids: string[] = [];
  const title = raw
    .replace(/(^|\s)#([^\s#]+)/g, (_, space: string, name: string) => {
      ids.push(ensureTag(name));
      return space;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { title, ids };
}
/** `ticket` is the ticket it is a step of, if any. */
export function addTask(raw: string, tags: string[] = [], ticket = ''): Task | undefined {
  const { title, ids } = readTags(raw);
  if (title)
    return put('tasks', { id: newId('k'), text: title, tags: [...new Set([...tags, ...ids])], done: false, order: Date.now(), t: ticket });
}

/** "[26/12/26, 7:41 PM] Mira: text" and "26/12/26, 19:41 - Mira: text" are how WhatsApp copies and exports chats. */
export function parseChat(raw: string) {
  const line =
    /^\u200e?\[?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?)\]?\s*(?:-\s*)?([^:]{1,40}):\s?(.*)$/i;
  const out: Pick<Message, 'who' | 'time' | 'text'>[] = [];
  for (const l of raw.split(/\r?\n/)) {
    const m = l.match(line);
    const last = out.at(-1);
    if (m)
      out.push({
        who: m[3]!.trim(),
        time: m[2]!
          .replace(/(\d[:.]\d\d)[:.]\d\d/, '$1')
          .trim()
          .toLowerCase(),
        text: m[4]!.trim(),
      });
    else if (l.trim() && last?.time) last.text += `\n${l.trim()}`;
    else if (l.trim()) out.push({ who: get().me, time: '', text: l.trim() });
  }
  return out.filter((m) => m.text && !/omitted$|end-to-end encrypted/i.test(m.text)).slice(-40);
}
