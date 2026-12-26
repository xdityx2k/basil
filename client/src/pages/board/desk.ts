// What you are doing on the board right now: which one is open, the tool in your hand and what is chosen.
import { create } from 'zustand';
import { boardOf, change, ITEMS, makeItem, PAGE_SIZE, PAGES, placePages, type BoardId, type Step } from '../../data/board.ts';
import { get } from '../../data/store.ts';
import { newId } from '../../data/work.ts';
import { Camera, type Box, type Spot } from './camera.ts';

export type Tool = 'select' | 'hand' | 'note' | 'text' | 'pen' | 'sticker';
interface Desk {
  board: BoardId;
  tool: Tool;
  /** The colour of the next post-it, the next pen line, and the next sticker. */
  paper: number;
  ink: number;
  sticker: string;
  chosen: string[];
  editing: string;
}
export const useDesk = create<Desk>()(() => ({
  board: 'mine',
  tool: 'select',
  paper: 0,
  ink: 0,
  sticker: 'heart',
  chosen: [],
  editing: '',
}));
export const desk = useDesk.getState;
export const setDesk = useDesk.setState;
export const cameras: Record<BoardId, Camera> = { mine: new Camera(), team: new Camera() };
export const camera = () => cameras[desk().board];
export const hold = (tool: Tool) => setDesk({ tool, chosen: [], editing: '' });
export const openBoard = (board: BoardId) => setDesk({ board, tool: 'select', chosen: [], editing: '' });

export const PENS = ['#1d1d1f', '#f0483e', '#ff9f1c', '#2fb457', '#2f80f7', '#8a63f0', '#ffffff'];

/** Everything on the open board, with its place. Things that size themselves are measured on screen. */
export function boxes(): (Box & { id: string })[] {
  const { board } = desk();
  const pages = placePages(get()[PAGES[board]]).map(({ note, x, y }) => ({ id: note.id, x, y, ...PAGE_SIZE }));
  const items = get()[ITEMS[board]].map(({ id, x, y, w, h }) => {
    const el = elementOf(id);
    return { id, x, y, w: el?.offsetWidth || w || 120, h: el?.offsetHeight || h || 40 };
  });
  return [...pages, ...items];
}
/** Room for something new: the middle of the view, or the nearest free place to the right of it. */
export function roomFor({ w, h }: { w: number; h: number }): Spot {
  const middle = camera().middle;
  const taken = boxes();
  const y = Math.round(middle.y - h / 2);
  let x = Math.round(middle.x - w / 2);
  const inTheWay = () => taken.find((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y);
  for (let b = inTheWay(); b; b = inTheWay()) x = Math.round(b.x + b.w) + 24;
  return { x, y };
}
export const elementOf = (id: string) => document.querySelector<HTMLElement>(`.world > [data-id="${CSS.escape(id)}"]`);

const itemOf = (id: string) => get()[ITEMS[desk().board]].find((i) => i.id === id);
const pageOf = (id: string) => get()[PAGES[desk().board]].find((n) => n.id === id);
export const thingOf = (id: string) => itemOf(id) ?? pageOf(id);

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
export function remove(ids: string[]) {
  const { board } = desk();
  change(
    ids.flatMap((id): Step[] => {
      const from = thingOf(id);
      return from ? [{ board, id, from, to: null }] : [];
    }),
  );
  setDesk({ chosen: [], editing: '' });
}
/** Copies items to a board. Pages stay where they are. */
export function copy(ids: string[], board = desk().board, by: Spot = { x: 28, y: 28 }) {
  const made = ids.flatMap((id) => {
    const i = itemOf(id);
    return i ? [{ ...makeItem(board, { ...i, x: i.x + by.x, y: i.y + by.y }) }] : [];
  });
  const top = made[0]?.z ?? 0;
  const steps = made.map((m, k): Step => ({ board, id: m.id, from: null, to: { ...m, z: top + k } }));
  change(steps);
  return steps.map((s) => s.id);
}
export function moveToOther(ids: string[]) {
  const { board } = desk();
  const other: BoardId = board === 'mine' ? 'team' : 'mine';
  change(
    ids.flatMap((id): Step[] => {
      const from = thingOf(id);
      if (!from) return [];
      const fresh = newId(id[0]!);
      return [
        { board, id, from, to: null },
        { board: other, id: fresh, from: null, to: { ...from, id: fresh } },
      ];
    }),
  );
  setDesk({ chosen: [] });
}
/** Opens the board something is on, and goes there if it is out of sight. */
export function lookAt(id: string) {
  const board = boardOf(id);
  if (!board) return;
  setDesk({ board, tool: 'select', chosen: [id], editing: '' });
  const box = boxes().find((b) => b.id === id);
  if (box && !cameras[board].sees(box)) cameras[board].fit([box]);
}
