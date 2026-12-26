// What you are doing on the board right now: which one is open, the tool in your hand and what is chosen.
import { create } from 'zustand';
import type { End, Item, Note, ShapeId } from '../../../../shared/model.ts';
import { boardWith, change, itemsOn, makeItem, onBoard, PAGE_SIZE, pagesOn, placePages, type Step } from '../../data/board.ts';
import { newId } from '../../data/work.ts';
import { Camera, type Box, type Spot } from './camera.ts';
import { boxOfLine, shifted } from './lines.ts';

export type Tool = 'select' | 'hand' | 'note' | 'text' | 'shape' | 'line' | 'pen' | 'sticker' | 'section';
interface Desk {
  board: string;
  tool: Tool;
  /** The colour of the next post-it, shape and pen line, and which shape and sticker come next. */
  paper: number;
  fill: number;
  ink: number;
  shape: ShapeId;
  sticker: string;
  chosen: string[];
  editing: string;
  /** The person whose view you are following. */
  following: string;
}
const EMPTY_HANDED = { tool: 'select', chosen: [] as string[], editing: '' } as const;
export const useDesk = create<Desk>()(() => ({
  board: '',
  paper: 0,
  fill: 0,
  ink: 0,
  shape: 'round',
  sticker: 'heart',
  following: '',
  ...EMPTY_HANDED,
}));
export const desk = useDesk.getState;
export const setDesk = useDesk.setState;
export const hold = (tool: Tool) => setDesk({ ...EMPTY_HANDED, tool });
export const openBoard = (board: string) => board !== desk().board && setDesk({ ...EMPTY_HANDED, board, following: '' });

const cameras = new Map<string, Camera>();
export function cameraOf(board: string) {
  const camera = cameras.get(board) ?? new Camera();
  cameras.set(board, camera);
  return camera;
}
export const camera = () => cameraOf(desk().board);

export const PENS = ['#1d1d1f', '#f0483e', '#ff9f1c', '#2fb457', '#2f80f7', '#8a63f0', '#ffffff'];
export const FILLS = ['#ffffff', '#ffe9a3', '#ffd3c0', '#ffd0e1', '#e2d7ff', '#cde7ff', '#cdeed1', '#1d1d1f'];

export const isItem = (t: Item | Note): t is Item => 'kind' in t;
type Placed = Box & { id: string };
/** Everything on the open board, with its place. Things that size themselves are measured on screen. */
export function boxes(): Placed[] {
  const { board } = desk();
  const pages = placePages(pagesOn(board)).map(({ note, x, y }) => ({ id: note.id, x, y, ...PAGE_SIZE }));
  const items = itemsOn(board);
  const solid = items
    .filter((i) => i.kind !== 'line')
    .map(({ id, x, y, w, h }) => {
      const el = elementOf(id);
      return { id, x, y, w: el?.offsetWidth || w || 120, h: el?.offsetHeight || h || 40 };
    });
  const known = new Map<string, Placed>([...pages, ...solid].map((b) => [b.id, b]));
  const lines = items.filter((i) => i.kind === 'line').map((l) => ({ id: l.id, ...boxOfLine(l, (id) => known.get(id)) }));
  return [...known.values(), ...lines];
}
/** Room for something new: the middle of the view, or the nearest free place to the right of it. */
export function roomFor({ w, h }: { w: number; h: number }): Spot {
  const middle = camera().middle;
  const taken = boxes().filter((b) => thingKind(b.id) !== 'section');
  const y = Math.round(middle.y - h / 2);
  let x = Math.round(middle.x - w / 2);
  const inTheWay = () => taken.find((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y);
  for (let b = inTheWay(); b; b = inTheWay()) x = Math.round(b.x + b.w) + 24;
  return { x, y };
}
export const elementOf = (id: string) => document.querySelector<HTMLElement>(`.world > [data-id="${CSS.escape(id)}"]`);

export const thingOf = (id: string): Item | Note | undefined =>
  itemsOn(desk().board).find((i) => i.id === id) ?? pagesOn(desk().board).find((n) => n.id === id);
export function thingKind(id: string) {
  const t = thingOf(id);
  return t && isItem(t) ? t.kind : t && 'page';
}

/* What can be done to the things you have chosen. All of it can be undone. */
export function add(item: Parameters<typeof makeItem>[1]) {
  const { board } = desk();
  const made = makeItem(board, item);
  change([{ board, id: made.id, from: null, to: made }]);
  return made;
}
export function edit(ids: string[], next: (id: string) => object) {
  const { board } = desk();
  change(
    ids.flatMap((id): Step[] => {
      const from = thingOf(id);
      return from ? [{ board, id, from, to: { ...from, ...next(id) } }] : [];
    }),
  );
}
/** Moves things by some distance. Connectors that hold on to something stay with it. */
export function moveBy(ids: string[], by: Spot, z?: (id: string) => number | undefined) {
  const at = new Map(boxes().map((b) => [b.id, b]));
  edit(ids, (id) => {
    const t = thingOf(id)!;
    if (isItem(t) && t.kind === 'line') return { from: shifted(t.from!, true, by), to: shifted(t.to!, true, by) };
    const b = at.get(id)!;
    const top = z?.(id);
    return { x: Math.round(b.x + by.x), y: Math.round(b.y + by.y), ...(top != null && isItem(t) && t.kind !== 'section' && { z: top }) };
  });
}
export function remove(ids: string[]) {
  const { board } = desk();
  // A connector goes away with whatever it holds on to.
  const loose = itemsOn(board).filter((i) => i.kind === 'line' && [i.from?.i, i.to?.i].some((e) => e && ids.includes(e)));
  change(
    [...new Set([...ids, ...loose.map((l) => l.id)])].flatMap((id): Step[] => {
      const from = thingOf(id);
      return from ? [{ board, id, from, to: null }] : [];
    }),
  );
  setDesk({ chosen: [], editing: '' });
}

/** The same things under new ids. Connectors between them hold on to the new ones, and let go of anything left behind. */
function renamed<T extends Item | Note>(things: T[]): { was: string; now: T }[] {
  const ids = new Map(things.map((t) => [t.id, newId(t.id[0]!)]));
  const at = new Map(boxes().map((b) => [b.id, b]));
  const end = (e: End): End => {
    if (!e.i) return e;
    const b = at.get(e.i);
    return ids.has(e.i) || !b ? { ...e, i: ids.get(e.i) } : { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  };
  return things.map((t) => ({
    was: t.id,
    now: { ...t, id: ids.get(t.id)!, ...(isItem(t) && t.kind === 'line' && { from: end(t.from!), to: end(t.to!) }) },
  }));
}
/** Copies items, a little to the side. Pages stay as they are. */
export function copy(ids: string[], by: Spot = { x: 28, y: 28 }) {
  const { board } = desk();
  const items = ids.map(thingOf).filter((t): t is Item => !!t && isItem(t));
  const steps = renamed(items).map(({ now: i }, k): Step => {
    const next = i.kind === 'line' ? { from: shifted(i.from!, true, by), to: shifted(i.to!, true, by) } : { x: i.x + by.x, y: i.y + by.y };
    const made = makeItem(board, { ...i, ...next });
    return { board, id: i.id, from: null, to: { ...made, id: i.id, z: i.kind === 'section' ? 0 : made.z + k } };
  });
  change(steps);
  return steps.map((s) => s.id);
}
export function moveToBoard(ids: string[], other: string) {
  const { board } = desk();
  const things = ids.map(thingOf).filter((t) => !!t);
  change(
    renamed(things).flatMap(({ was, now }): Step[] => {
      const { b: _, ...rest } = now;
      return [
        { board, id: was, from: thingOf(was)!, to: null },
        { board: other, id: now.id, from: null, to: { ...rest, ...onBoard(other) } as Item | Note },
      ];
    }),
  );
  setDesk({ chosen: [] });
}
/** Chooses something on the open board, and goes there if it is out of sight. */
export function lookAt(id: string) {
  if (boardWith(id) !== desk().board) return;
  setDesk({ ...EMPTY_HANDED, chosen: [id] });
  const box = boxes().find((b) => b.id === id);
  if (box && !camera().sees(box)) camera().fit([box]);
}
