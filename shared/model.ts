// What Basil stores. The server and the interface both read these types.

export const STAGES = [
  { id: 'brief', name: 'In brief', tomato: 'Backlog' },
  { id: 'explore', name: 'Designing', tomato: 'In design' },
  { id: 'feedback', name: 'In review', tomato: 'In review' },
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
  size?: Size;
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
  /* Work is nested: a project holds sprints and tickets, a sprint holds tickets, and a ticket holds tasks. Every level is optional.
     A ticket in a project's sprint is always in that project too; see placed(). */
  project?: string;
  sprint?: string;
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
/** Work that belongs together, with the people on it. */
export interface Project {
  id: string;
  name: string;
  about?: string;
  /** One of the tag colours. */
  c: number;
  team: Who[];
  due?: string;
  done?: boolean;
  at: string;
  by?: Who;
}
/** A stretch of days with one goal, inside a project or on its own. Both days count. */
export interface Sprint {
  id: string;
  name: string;
  project?: string;
  goal?: string;
  from: string;
  to: string;
}
export const HEALTH = [
  { id: 'good', name: 'On track' },
  { id: 'risk', name: 'At risk' },
  { id: 'stuck', name: 'Stuck' },
] as const;
export type Health = (typeof HEALTH)[number]['id'];
export const healthName = (h: Health) => HEALTH.find((x) => x.id === h)!.name;
/** Something said on a ticket or a project. With a health, it is a status update. */
export interface Comment {
  id: string;
  /** The ticket or project. */
  t: string;
  who: Who;
  text: string;
  health?: Health;
  at: string;
  /** The comment, or the feedback on a design, that this one answers. */
  re?: string;
  /** The revision it is about. Without one, it is about whichever was the latest when it was written. */
  r?: string;
}
/** What people can answer with instead of words. */
export const REACTIONS = {
  up: '👍',
  love: '❤️',
  party: '🎉',
  eyes: '👀',
  fire: '🔥',
  laugh: '😂',
  wow: '😮',
  clap: '👏',
  hundred: '💯',
  rocket: '🚀',
  star: '⭐️',
  idea: '💡',
  think: '🤔',
  thanks: '🙏',
  done: '✅',
  down: '👎',
} as const;
export type ReactionId = keyof typeof REACTIONS;
export const REACTION_IDS = Object.keys(REACTIONS) as ReactionId[];
/** One person's reaction to something someone said. */
export interface Like {
  id: string;
  /** The comment, feedback or message it is on. */
  on: string;
  who: Who;
  e: ReactionId;
  /** On a message, the people in that conversation. Nobody else sees it. */
  people?: Who[];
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
  /** When it was sent, where the time was not only written down as words. */
  at?: string;
  /** The ticket it became, or was added to. It is then dealt with for everyone. */
  made?: string;
}
/** One message between people. Those with the same `chat` make a conversation, and only the people in it ever see it. */
export interface Letter {
  id: string;
  chat: string;
  who: Who;
  /** Everyone in it, the sender too. */
  people: Who[];
  subject?: string;
  text: string;
  /** Something in Basil that was shared with it: the same address a window would open. */
  link?: string;
  at: string;
}
/** What one person did with a conversation or a message in their own inbox. */
export interface Mark {
  id: string;
  /** Read up to here. */
  seen?: string;
  /** Archived at this moment. Anything newer brings it back. */
  done?: string;
  star?: boolean;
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
  /** The shared board it lies on. Missing: the team board. */
  b?: string;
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
/** One end of a connector: a place, and the thing it holds on to, if any. */
export interface End {
  i?: string;
  x: number;
  y: number;
}
export const SHAPES = ['rect', 'round', 'oval', 'diamond', 'triangle', 'arrow', 'star', 'bubble', 'hexagon'] as const;
export type ShapeId = (typeof SHAPES)[number];
export const ITEM_KINDS = ['note', 'text', 'draw', 'sticker', 'img', 'shape', 'line', 'section', 'card', 'comment'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const BRUSHES = ['pen', 'marker', 'highlighter'] as const;
export type BrushId = (typeof BRUSHES)[number];
export const ROUTES = ['curve', 'straight', 'elbow'] as const;
export type RouteId = (typeof ROUTES)[number];
/** One thing on a board. */
export interface Item {
  id: string;
  /** The shared board it lies on. Missing: the team board. */
  b?: string;
  kind: ItemKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Later things lie on top. */
  z: number;
  /** How far it is turned, in degrees. */
  turn?: number;
  /** A post-it, shape or pen colour. */
  c?: number;
  /** Things with the same group are chosen and moved together. */
  g?: string;
  /** Locked things stay where they are. */
  lock?: boolean;
  text?: string;
  /** The size of the words. Missing: as large as fits, or the usual size for text. */
  fs?: number;
  /** Any of b, i and u: bold, italic, underlined. */
  mark?: string;
  align?: 'left' | 'center' | 'right';
  /** A pen line: "x,y x,y", measured from its own corner, and what it was drawn with. */
  pts?: string;
  brush?: BrushId;
  /** How thick a pen line or connector is. */
  thick?: number;
  sticker?: string;
  shape?: ShapeId;
  /** Where a connector starts and ends, how it gets there, and at how many ends it has a tip. */
  from?: End;
  to?: End;
  route?: RouteId;
  tips?: number;
  dash?: boolean;
  img?: string;
  /** The ticket a card stands for. */
  t?: string;
  /** The comment this one answers. */
  re?: string;
  /** A comment that has been dealt with. */
  done?: boolean;
  by?: Who;
  at: string;
}
/** A shared board. Someone's own board is not one of these: it lives with their private things. */
export interface BoardDoc {
  id: string;
  name: string;
  /** What everyone on the team may do with it. */
  open: BoardAccess;
  /** People it was shared with by name, whatever the rest of the team may do. */
  people?: Record<Who, Exclude<BoardAccess, 'none'>>;
  project?: string;
  at: string;
  by?: Who;
}
export type BoardAccess = 'none' | 'view' | 'comment' | 'edit';
/** The board everyone starts with. It exists even before anyone has renamed or shared it. */
export const TEAM_BOARD: BoardDoc = { id: 'team', name: 'Team board', open: 'edit', at: '' };
export interface Task {
  id: string;
  text: string;
  tags?: string[];
  done: boolean;
  order: number;
  size?: Size;
  /** The ticket it is a step of. */
  t?: string;
}
/** How big a piece of work is: small, medium or large. */
export type Size = 1 | 2 | 3;
export const PETS = ['cat', 'dog', 'rabbit', 'fox'] as const;
export type PetKind = (typeof PETS)[number];
/** Finished work, eaten. */
export interface Meal {
  /** The ticket or task it was. */
  id: string;
  what: string;
  size: Size;
  at: string;
}
/** How the pet was at `at`. How it is now follows from the time since. */
export interface Pet {
  kind: PetKind;
  name: string;
  /** 0 is starving, 100 is full. */
  full: number;
  /** 0 is very thin, 50 is just right, 100 is round. */
  weight: number;
  at: string;
  born: string;
  /** In its house on the home screen, and not walking over everything. */
  home?: boolean;
  meals: Meal[];
}
/** One person's own settings. 'dock' has the order of the tiles, 'look' the layout, 'home' what is taken off the home screen,
    'pet' the pet, 'toss' the best score, 'alerts' what is muted and 'weather' the place. */
export interface Pref {
  id: string;
  order?: string[];
  layout?: 'dock' | 'sidebar';
  theme?: 'auto' | 'light' | 'dark';
  wall?: WallId;
  /** How the Tickets app shows them. */
  tickets?: 'list' | 'board' | 'calendar';
  /** The sidebar shows only symbols. */
  slim?: boolean;
  /** What is closed: projects in the sidebar, parts of the home screen, or kinds of notifications. */
  shut?: string[];
  /** How wide you made a panel or a column, in pixels. */
  widths?: Record<string, number>;
  pet?: Pet;
  best?: number;
  /** Where the weather is for: a name, and how the weather service knows it. */
  place?: string;
  key?: string;
}

/** Everyone on the team sees these. */
export interface Shared {
  tickets: Ticket;
  rounds: Round;
  feedback: Feedback;
  tags: Tag;
  projects: Project;
  sprints: Sprint;
  comments: Comment;
  likes: Like;
  goals: Goal;
  messages: Message;
  letters: Letter;
  boards: BoardDoc;
  notes: Note;
  items: Item;
}
/** Only their owner ever sees these. */
export interface Mine {
  tasks: Task;
  mynotes: Note;
  myitems: Item;
  prefs: Pref;
  marks: Mark;
}
export type Docs = Shared & Mine;
export type Coll = keyof Docs;
export const SHARED = [
  'tickets',
  'rounds',
  'feedback',
  'tags',
  'projects',
  'sprints',
  'comments',
  'likes',
  'goals',
  'messages',
  'letters',
  'boards',
  'notes',
  'items',
] as const satisfies (keyof Shared)[];
export const MINE = ['tasks', 'mynotes', 'myitems', 'prefs', 'marks'] as const satisfies (keyof Mine)[];
export const COLLS: readonly Coll[] = [...SHARED, ...MINE];
export const isColl = (v: string): v is Coll => (COLLS as readonly string[]).includes(v);
export const isMine = (v: Coll) => (MINE as readonly string[]).includes(v);

/** What can be behind your windows. Each has a picture in client/public/walls, except Basil, which has one for the day and one for the night. */
export const WALLS = [
  { id: 'basil', name: 'Basil' },
  { id: 'silk', name: 'Silk' },
  { id: 'tide', name: 'Tide' },
  { id: 'petal', name: 'Petals' },
  { id: 'mist', name: 'Mist' },
  { id: 'pebbles', name: 'Pebbles' },
  { id: 'ink', name: 'Ink' },
  { id: 'ember', name: 'Ember' },
] as const;
export type WallId = (typeof WALLS)[number]['id'];

/** Everything in the kitchen garden that people can be. Each has a picture in client/public/faces. */
export const FACES = [
  'tomato',
  'garlic',
  'aubergine',
  'lemon',
  'mushroom',
  'chilli',
  'avocado',
  'carrot',
  'blueberry',
  'corn',
  'onion',
  'radish',
  'peas',
  'pumpkin',
  'broccoli',
  'strawberry',
] as const;
export type FaceId = (typeof FACES)[number];
export const faceOf = (v: unknown) => FACES.find((f) => f === v);

export interface Person {
  id: string;
  name: string;
  uid?: string;
  email?: string;
  role?: string;
  color?: string;
  /** The character they chose as their picture, from FACES. */
  face?: FaceId;
  off?: boolean;
  team?: TeamId;
  access?: Access;
}

/* Who may do what. The interface and the server both ask here, so they can never disagree. */
export const AREAS = [
  { id: 'tickets', name: 'Tickets', about: 'Tickets, projects, sprints and tags' },
  { id: 'reviews', name: 'Reviews', about: 'Revisions, feedback and decisions' },
  { id: 'board', name: 'Boards', about: 'Boards that are open to the whole team' },
  { id: 'inbox', name: 'Inbox', about: 'WhatsApp, Figma and Tomato messages' },
  { id: 'team', name: 'Team', about: 'Who has what, and what was decided' },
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

const AREA_OF: Record<Exclude<keyof Shared, 'letters' | 'likes'>, AreaId> = {
  tickets: 'tickets',
  tags: 'tickets',
  goals: 'tickets',
  projects: 'tickets',
  sprints: 'tickets',
  comments: 'tickets',
  rounds: 'reviews',
  feedback: 'reviews',
  messages: 'inbox',
  boards: 'board',
  notes: 'board',
  items: 'board',
};
export interface Actor {
  id: string;
  admin: boolean;
  access: Access;
}
export const levelIn = (who: Actor, area: AreaId): Level => (who.admin ? 2 : who.access[area]);
/** What someone may do on a board. Sharing it with them by name counts even if boards are otherwise closed to them. */
export function levelOn(who: Actor, board: BoardDoc): Level {
  if (who.admin || board.by === who.id) return 2;
  const [named, open] = [board.people?.[who.id], board.open].map((a): Level =>
    a === 'edit' ? 2 : a === 'view' || a === 'comment' ? 1 : 0,
  );
  return Math.max(named!, Math.min(open!, who.access.board)) as Level;
}
/** May they leave comments on it? Anyone who can change a board can also talk about it. */
export const mayTalkOn = (who: Actor, board: BoardDoc) =>
  levelOn(who, board) === 2 || (levelOn(who, board) === 1 && [board.people?.[who.id], board.open].includes('comment'));
const ON_BOARDS: readonly Coll[] = ['boards', 'notes', 'items'];
export const isOnBoard = (coll: Coll) => ON_BOARDS.includes(coll);
type FindBoard = (id: string) => BoardDoc | undefined;
/** The board a shared document is, or lies on. One that was deleted took everything on it along. */
function boardFor(coll: Coll, doc: object, find: FindBoard) {
  if (coll === 'boards') return doc as BoardDoc;
  const id = (doc as Item).b || TEAM_BOARD.id;
  return find(id) ?? (id === TEAM_BOARD.id ? TEAM_BOARD : undefined);
}
export function maySee(who: Actor, coll: Coll, doc: object, find: FindBoard) {
  if (isMine(coll)) return true;
  // Not even a super admin reads other people's conversations.
  if (coll === 'letters') return (doc as Letter).people.includes(who.id);
  if (coll === 'likes') return (doc as Like).people?.includes(who.id) ?? true;
  if (!isOnBoard(coll)) return levelIn(who, AREA_OF[coll as keyof typeof AREA_OF]) > 0;
  const board = boardFor(coll, doc, find);
  return !!board && levelOn(who, board) > 0;
}
/** May this person turn `old` into `next`? Either is null when something is made or removed. */
export function mayChange(who: Actor, coll: Coll, old: object | null, next: object | null, find: FindBoard) {
  if (isMine(coll)) return true;
  const sides = [old, next].filter((d) => !!d);
  // Once sent, a message can be taken back but not rewritten.
  if (coll === 'letters') return sides.length === 1 && (sides[0] as Letter).who === who.id && maySee(who, coll, sides[0]!, find);
  if (coll === 'likes') return sides.every((d) => (d as Like).who === who.id && maySee(who, coll, d, find));
  if (coll === 'boards') {
    if (!old && (next as BoardDoc).id !== TEAM_BOARD.id) return who.admin || who.access.board === 2;
    const board = (old as BoardDoc | null) ?? TEAM_BOARD;
    return next ? levelOn(who, board) === 2 : who.admin || board.by === who.id;
  }
  if (isOnBoard(coll))
    return sides.every((d) => {
      const board = boardFor(coll, d, find);
      if (!board) return false;
      const ownComment = (d as Item).kind === 'comment' && (d as Item).by === who.id && mayTalkOn(who, board);
      return levelOn(who, board) === 2 || (coll === 'items' && ownComment);
    });
  const level = levelIn(who, AREA_OF[coll as keyof typeof AREA_OF]);
  // Everyone who sees a ticket can talk about it, in their own name. How the work is going is for the people doing it.
  if (coll === 'comments')
    return (
      level > 0 &&
      sides.every((c) => (c as Comment).who === who.id || (!next && who.admin)) &&
      (level === 2 || !(next as Comment | null)?.health)
    );
  if (level !== 1 || coll !== 'tickets') return level === 2;
  // Someone who can only look may still ask for work, and correct what they asked for until a designer has it.
  const isOpenRequest = (t: Partial<Ticket>) => t.by === who.id && t.stage === 'brief' && !t.who && !t.picked;
  return sides.every((t) => isOpenRequest(t));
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
