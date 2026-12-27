// What you are doing on the board right now: which one is open, the tool in your hand and what is chosen.
import { create } from 'zustand';
import type { BrushId, Item, Note, RouteId, ShapeId } from '../../../../shared/model.ts';
import { boardWith, itemsOn, NOTE_SIZE, pagesOn, PAGE_SIZE, placePages } from '../../data/board.ts';
import { Camera, sheetFor, type Box, type Spot } from './camera.ts';
import { boxOfLine } from './lines.ts';

export const TOOLS = ['select', 'hand', 'note', 'text', 'shape', 'line', 'pen', 'eraser', 'section', 'sticker', 'comment', 'card'] as const;
export type Tool = (typeof TOOLS)[number];
/** What you may do on a board: change everything, or only leave comments. */
export interface Rights {
  change: boolean;
  talk: boolean;
}
interface Desk {
  board: string;
  may: Rights;
  tool: Tool;
  /** What the next thing you make is like. */
  paper: number;
  noteSize: NoteSize;
  fill: number;
  shape: ShapeId;
  route: RouteId;
  brush: BrushId;
  /** Each brush remembers its own colour and thickness. */
  brushes: Record<BrushId, { c: number; thick: number }>;
  sticker: string;
  frame: FrameSize;
  chosen: string[];
  editing: string;
  /** The person whose view you are following. */
  following: string;
  /** The comment that is open, or where a new one goes. */
  talk: string | Spot | null;
  /** Where the menu of a right click is, on the surface. */
  menu: Spot | null;
  finding: boolean;
  /** The list of shortcuts is open. */
  help: boolean;
  /** Kept from one board to the next. */
  grid: boolean;
  map: boolean;
  comments: boolean;
}

export const NOTE_SIZES = { s: 120, m: NOTE_SIZE.w, l: 320, xl: 480 };
export type NoteSize = keyof typeof NOTE_SIZES;
export const FRAME_SIZES = {
  wide: { name: '16:9', w: 1280, h: 720 },
  classic: { name: '4:3', w: 1024, h: 768 },
  square: { name: '1:1', w: 800, h: 800 },
  phone: { name: 'Phone', w: 390, h: 844 },
  page: { name: 'A4', w: 794, h: 1123 },
};
export type FrameSize = keyof typeof FRAME_SIZES;
export const THICK: Record<BrushId, number[]> = { pen: [2, 4, 7], marker: [9, 14, 22], highlighter: [18, 30, 46] };
export const PENS = ['#1d1d1f', '#f0483e', '#ff9f1c', '#ffd21f', '#2fb457', '#2f80f7', '#8a63f0', '#ff6fae', '#ffffff'];
export const FILLS = ['#ffffff', '#ffe9a3', '#ffd3c0', '#ffd0e1', '#e2d7ff', '#cde7ff', '#cdeed1', '#1d1d1f'];

const EMPTY_HANDED = { tool: 'select', chosen: [] as string[], editing: '', talk: null, menu: null, finding: false, help: false } as const;
export const useDesk = create<Desk>()(() => ({
  board: '',
  may: { change: false, talk: false },
  paper: 0,
  noteSize: 'm',
  fill: 0,
  shape: 'round',
  route: 'curve',
  brush: 'pen',
  brushes: { pen: { c: 0, thick: 4 }, marker: { c: 5, thick: 14 }, highlighter: { c: 3, thick: 30 } },
  sticker: 'heart',
  frame: 'wide',
  following: '',
  grid: true,
  map: true,
  comments: true,
  ...EMPTY_HANDED,
}));
export const desk = useDesk.getState;
export const setDesk = useDesk.setState;
export const hold = (tool: Tool) => setDesk({ ...EMPTY_HANDED, tool });
export const openBoard = (board: string, may: Rights) =>
  setDesk(board === desk().board ? { may } : { ...EMPTY_HANDED, board, may, following: '' });

const cameras = new Map<string, Camera>();
export function cameraOf(board: string) {
  const camera = cameras.get(board) ?? new Camera();
  cameras.set(board, camera);
  return camera;
}
export const camera = () => cameraOf(desk().board);

/* What is on the board */
export const isItem = (t: Item | Note): t is Item => 'kind' in t;
export const elementOf = (id: string) => document.querySelector<HTMLElement>(`.world > [data-id="${CSS.escape(id)}"]`);
export const thingOf = (id: string): Item | Note | undefined =>
  itemsOn(desk().board).find((i) => i.id === id) ?? pagesOn(desk().board).find((n) => n.id === id);
export const itemOf = (id: string) => {
  const t = thingOf(id);
  return t && isItem(t) ? t : undefined;
};
export type ThingKind = Item['kind'] | 'page';
export function thingKind(id: string): ThingKind | undefined {
  const t = thingOf(id);
  return t && (isItem(t) ? t.kind : 'page');
}
export const isLocked = (id: string) => !!itemOf(id)?.lock;

export type Placed = Box & { id: string; kind: ThingKind };
/** Everything on the open board, with its place. Only text sizes itself, so only text is measured on screen. */
export function boxes(): Placed[] {
  const { board } = desk();
  const known = new Map<string, Placed>();
  for (const { note, x, y } of placePages(pagesOn(board))) known.set(note.id, { id: note.id, kind: 'page', x, y, ...PAGE_SIZE });
  const items = itemsOn(board);
  for (const { id, kind, x, y, w, h } of items) {
    if (kind === 'line' || kind === 'comment') continue;
    const el = kind === 'text' ? elementOf(id) : null;
    known.set(id, { id, kind, x, y, w: el?.offsetWidth || w || 120, h: el?.offsetHeight || h || 40 });
  }
  for (const l of items) if (l.kind === 'line') known.set(l.id, { id: l.id, kind: 'line', ...boxOfLine(l, (id) => known.get(id)) });
  return [...known.values()];
}
export const boxesOf = (ids: string[]) => boxes().filter((b) => ids.includes(b.id));
/** Gives the sheet the size that what is on it needs. */
export function layOutSheet() {
  camera().sheet = sheetFor(boxes());
}
/** Room for something new: the middle of the view, or the nearest free place to the right of it. */
export function roomFor({ w, h }: { w: number; h: number }): Spot {
  const middle = camera().view;
  const taken = boxes().filter((b) => b.kind !== 'section');
  const y = Math.round(middle.y - h / 2);
  let x = Math.round(middle.x - w / 2);
  const inTheWay = () => taken.find((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y);
  for (let b = inTheWay(); b; b = inTheWay()) x = Math.round(b.x + b.w) + 24;
  return { x, y };
}

/* Choosing */
/** These, and everything in the same groups. */
export function withGroups(ids: string[]) {
  const groups = new Set(ids.map((id) => itemOf(id)?.g).filter(Boolean));
  if (!groups.size) return ids;
  const mates = itemsOn(desk().board).filter((i) => i.g && groups.has(i.g));
  return [...new Set([...ids, ...mates.map((i) => i.id)])];
}
export const choose = (ids: string[], more: Partial<Desk> = {}) =>
  setDesk({ tool: 'select', editing: '', menu: null, talk: null, chosen: withGroups(ids), ...more });
/** Chooses something on the open board, and goes there if it is out of sight. */
export function lookAt(id: string) {
  if (boardWith(id) !== desk().board) return;
  const item = itemOf(id);
  if (item?.kind === 'comment') {
    setDesk({ ...EMPTY_HANDED, comments: true, talk: item.re ?? id });
    return camera().goTo({ x: item.x, y: item.y, zoom: camera().zoom });
  }
  setDesk({ ...EMPTY_HANDED, chosen: [id] });
  const [box] = boxesOf([id]);
  if (box && !camera().sees(box)) camera().fit([box]);
}
