// What Basil stores. The server and the interface both read these types.

export const STAGES = [
  { id: 'brief', name: 'Brief', tomato: 'Backlog' },
  { id: 'explore', name: 'Exploring', tomato: 'In design' },
  { id: 'feedback', name: 'In feedback', tomato: 'In review' },
  { id: 'refine', name: 'Refining', tomato: 'In design' },
  { id: 'done', name: 'Handed off', tomato: 'Ready to build' },
] as const;
export type StageId = (typeof STAGES)[number]['id'];
export const stageOf = (id: string) => STAGES.find((s) => s.id === id) ?? STAGES[0];

/** Who work comes from. `c` is one of the tag colours. */
export const TEAMS = [
  { id: 'design', name: 'Design', c: 0 },
  { id: 'founders', name: 'Founders', c: 1 },
  { id: 'product', name: 'Product', c: 3 },
  { id: 'engineering', name: 'Engineering', c: 6 },
  { id: 'marketing', name: 'Marketing', c: 5 },
  { id: 'sales', name: 'Sales', c: 2 },
  { id: 'other', name: 'Someone else', c: 7 },
] as const;
export type TeamId = (typeof TEAMS)[number]['id'];
export const teamOf = (id?: string) => TEAMS.find((t) => t.id === id) ?? TEAMS[0];

/** A person's id, or a plain name for someone outside Basil, such as a Figma commenter. */
export type Who = string;

export interface Ticket {
  id: string;
  no: string;
  title: string;
  brief?: string;
  stage: StageId;
  /** The designer. Empty while nobody has it. */
  who: Who;
  /** When the designer picked it up. null: not yet. Missing on tickets from before version 5; see pickedAt. */
  picked?: string | null;
  /** Every stage it entered, and when. */
  log?: { s: StageId; at: string }[];
  /** The team that asked for it, and the day they need it. */
  from?: TeamId;
  due?: string;
  tags?: string[];
  /** Empty: design only. 'TOM': waiting to be added to Tomato. Anything else: its Tomato id. */
  tom?: string;
  tomState?: string;
  /** The design is a phone screen, so it is shown narrow. */
  phone?: boolean;
  open?: { text: string; done: boolean }[];
  at: string;
  by?: Who;
}
export interface Round {
  id: string;
  t: string;
  title: string;
  what?: string;
  /** What came of it, for rounds that already have a newer one. */
  word?: string;
  img?: string;
  thumb?: string;
  /** A wider picture that shows more than the frame itself. */
  wide?: string;
  w?: number | null;
  h?: number | null;
  low?: boolean;
  figma?: string;
  dec?: string;
  why?: string;
  /** The round this decision went with. */
  pick?: string;
  status?: string;
  said?: { who: Who; at: string } | null;
  at: string;
  by?: Who;
}
export interface Feedback {
  id: string;
  t: string;
  r: string;
  who: Who;
  src: string;
  text: string;
  /** true: changed. false: kept as it was. null: not decided yet. */
  ok: boolean | null;
  did?: string;
  at: string;
  /** Where it is pinned, in percent of the picture. */
  x?: number;
  y?: number;
  /** The comment this one replies to. */
  re?: string;
}
export interface Tag {
  id: string;
  name: string;
  c: number;
}
export interface Goal {
  id: string;
  who: Who;
  text: string;
  done: boolean;
  day: string;
}
export interface Message {
  id: string;
  who: Who;
  src: string;
  time?: string;
  text: string;
  suggest?: string;
  tags?: string[];
  fb?: string;
  order: number;
}
export type BlockType = 'p' | 'h' | 'li' | 'todo' | 'q' | 'img';
export interface Block {
  k: string;
  t: BlockType;
  x: string;
  done?: boolean;
  img?: string;
}
export interface Note {
  id: string;
  title: string;
  blocks: Block[];
  at: string;
  up: string;
  by?: Who;
  owner?: string;
  /** The ticket it is linked to. */
  tk?: string;
  /** Where its page lies on the board. Missing until someone moves it. */
  x?: number;
  y?: number;
}
export type ItemKind = 'note' | 'text' | 'draw' | 'sticker' | 'img';
/** One thing on a board: a post-it, some text, a pen line, a sticker or a picture. */
export interface Item {
  id: string;
  kind: ItemKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Later things lie on top. */
  z: number;
  /** A post-it or pen colour. */
  c?: number;
  text?: string;
  /** A pen line: "x,y x,y", measured from its own corner. */
  pts?: string;
  sticker?: string;
  img?: string;
  by?: Who;
  at: string;
}
export interface Task {
  id: string;
  text: string;
  tags?: string[];
  done: boolean;
  order: number;
}
/** One person's own settings: 'dock' has the order of the tiles, 'look' has the layout. */
export interface Pref {
  id: string;
  order?: string[];
  layout?: 'dock' | 'sidebar';
  theme?: 'auto' | 'light' | 'dark';
}

/** Everyone on the team sees these. */
export interface Shared {
  tickets: Ticket;
  rounds: Round;
  feedback: Feedback;
  tags: Tag;
  goals: Goal;
  messages: Message;
  notes: Note;
  items: Item;
}
/** Only their owner ever sees these. */
export interface Mine {
  tasks: Task;
  mynotes: Note;
  myitems: Item;
  prefs: Pref;
}
export type Docs = Shared & Mine;
export type Coll = keyof Docs;
export const SHARED = ['tickets', 'rounds', 'feedback', 'tags', 'goals', 'messages', 'notes', 'items'] as const satisfies (keyof Shared)[];
export const MINE = ['tasks', 'mynotes', 'myitems', 'prefs'] as const satisfies (keyof Mine)[];
export const COLLS: readonly Coll[] = [...SHARED, ...MINE];
export const isColl = (v: string): v is Coll => (COLLS as readonly string[]).includes(v);
export const isMine = (v: Coll) => (MINE as readonly string[]).includes(v);

export interface Person {
  id: string;
  name: string;
  uid?: string;
  email?: string;
  role?: string;
  color?: string;
  off?: boolean;
  team?: TeamId;
  access?: Access;
}

/* Who may do what. The interface and the server both ask here, so they can never disagree. */
export const AREAS = [
  { id: 'tickets', name: 'Tickets', about: 'Tickets, tags and team goals' },
  { id: 'reviews', name: 'Reviews', about: 'Rounds, feedback and decisions' },
  { id: 'board', name: 'Team board', about: 'Post-its and pages shared with the team' },
  { id: 'inbox', name: 'Inbox', about: 'WhatsApp, Figma and Tomato messages' },
  { id: 'team', name: 'Team', about: 'Who is working on what, and for how long' },
] as const;
export type AreaId = (typeof AREAS)[number]['id'];
export const LEVELS = ['No access', 'Can look', 'Can change'] as const;
/** 0: no access. 1: can look. 2: can change. */
export type Level = 0 | 1 | 2;
export type Access = Record<AreaId, Level>;

export const PRESETS: { id: string; name: string; about: string; access: Access }[] = [
  {
    id: 'designer',
    name: 'Designer',
    about: 'Does everything except manage people and connections.',
    access: { tickets: 2, reviews: 2, board: 2, inbox: 2, team: 2 },
  },
  {
    id: 'requester',
    name: 'Other team',
    about: 'Asks for work and follows it. Can’t change the design team’s tickets.',
    access: { tickets: 1, reviews: 1, board: 0, inbox: 0, team: 0 },
  },
  {
    id: 'viewer',
    name: 'Can look',
    about: 'Sees all the work and changes nothing.',
    access: { tickets: 1, reviews: 1, board: 1, inbox: 0, team: 1 },
  },
];
export const FULL = PRESETS[0]!.access;
export const presetOf = (a: Access) => PRESETS.find((p) => AREAS.every((x) => p.access[x.id] === a[x.id]));
/** Reads access that came from outside. Anything missing or odd counts as no access. */
export function readAccess(v: unknown): Access {
  const given = (v ?? {}) as Partial<Record<AreaId, unknown>>;
  const level = (id: AreaId): Level => (given[id] === 2 ? 2 : given[id] === 1 ? 1 : 0);
  const access = Object.fromEntries(AREAS.map((a) => [a.id, level(a.id)])) as Access;
  // A review is about a ticket, and so is the team's time. Neither makes sense without tickets.
  return access.tickets ? access : { ...access, reviews: 0, team: 0 };
}

const AREA_OF: Record<keyof Shared, AreaId> = {
  tickets: 'tickets',
  tags: 'tickets',
  goals: 'tickets',
  rounds: 'reviews',
  feedback: 'reviews',
  messages: 'inbox',
  notes: 'board',
  items: 'board',
};
export interface Actor {
  id: string;
  admin: boolean;
  access: Access;
}
export const levelIn = (who: Actor, area: AreaId): Level => (who.admin ? 2 : who.access[area]);
export const maySee = (who: Actor, coll: Coll) => isMine(coll) || levelIn(who, AREA_OF[coll as keyof Shared]) > 0;
/** May this person turn `old` into `next`? Either is null when something is made or removed. */
export function mayChange(who: Actor, coll: Coll, old: object | null, next: object | null) {
  if (isMine(coll)) return true;
  const level = levelIn(who, AREA_OF[coll as keyof Shared]);
  if (level !== 1 || coll !== 'tickets') return level === 2;
  // Someone who can only look may still ask for work, and correct what they asked for until a designer has it.
  const isOpenRequest = (t: Partial<Ticket>) => t.by === who.id && t.stage === 'brief' && !t.who && !t.picked;
  return [old, next].every((t) => !t || isOpenRequest(t));
}

/* Picking up and moving tickets */
export const pickedAt = (t: Ticket) => t.picked ?? (t.picked === null || t.stage === 'brief' ? '' : t.at);
/** What changes when a ticket moves. Work that has started has always been picked up by someone. */
export function movedTo(t: Ticket, stage: StageId, by: Who, at: string): Partial<Ticket> {
  return {
    stage,
    log: [...(t.log ?? []), { s: stage, at }].slice(-60),
    ...(stage !== 'brief' && !pickedAt(t) && { picked: at, who: t.who || by }),
  };
}

export interface FigmaRef {
  key: string;
  node: string;
}
export function figmaRef(url?: string): FigmaRef | null {
  const file = String(url ?? '').match(
    /^https:\/\/(?:www\.)?figma\.com\/(?:design|file)\/([0-9a-zA-Z]{10,128})(?:\/branch\/([0-9a-zA-Z]{10,128}))?/,
  );
  const node = String(url ?? '').match(/[?&]node-id=(\d+)(?:-|:|%3A)(\d+)/i);
  return file && node ? { key: file[2] || file[1]!, node: `${node[1]}:${node[2]}` } : null;
}
export interface FigmaComment {
  id: string;
  re: string;
  who: string;
  text: string;
  at: string;
  x?: number;
  y?: number;
}
export interface Capture {
  img?: string;
  w?: number;
  h?: number;
  comments: FigmaComment[];
}
