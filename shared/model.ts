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

/** A person's id, or a plain name for someone outside Basil, such as a Figma commenter. */
export type Who = string;

export interface Ticket {
  id: string;
  no: string;
  title: string;
  brief?: string;
  stage: StageId;
  who: Who;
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
}
export interface Task {
  id: string;
  text: string;
  tags?: string[];
  done: boolean;
  order: number;
}
/** One person's own settings. Only 'dock' is used: the order of the dock tiles. */
export interface Pref {
  id: string;
  order?: string[];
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
}
/** Only their owner ever sees these. */
export interface Mine {
  tasks: Task;
  mynotes: Note;
  prefs: Pref;
}
export type Docs = Shared & Mine;
export type Coll = keyof Docs;
export const SHARED = ['tickets', 'rounds', 'feedback', 'tags', 'goals', 'messages', 'notes'] as const satisfies (keyof Shared)[];
export const MINE = ['tasks', 'mynotes', 'prefs'] as const satisfies (keyof Mine)[];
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
