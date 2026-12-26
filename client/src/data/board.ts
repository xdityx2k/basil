// The two boards: one only you see, and one the team shares. Post-its, text, pen lines, stickers and pictures are items.
// Longer notes are pages, and lie on the same boards.
import type { Item, Note } from '../../../shared/model.ts';
import { drop, get, patch, put, useBasil } from './store.ts';
import { now } from './time.ts';
import { newId } from './work.ts';

export type BoardId = 'mine' | 'team';
export const ITEMS = { mine: 'myitems', team: 'items' } as const;
export const PAGES = { mine: 'mynotes', team: 'notes' } as const;
export const useItems = (board: BoardId) => useBasil((s) => s[ITEMS[board]]);
export const usePages = (board: BoardId) => useBasil((s) => s[PAGES[board]]);
export const boardOf = (id: string): BoardId | null =>
  (['mine', 'team'] as const).find((b) => [...get()[ITEMS[b]], ...get()[PAGES[b]]].some((x) => x.id === id)) ?? null;

/** Post-it colours. The first is what a new one gets. */
export const PAPERS = ['#ffe278', '#ffc2a8', '#ffb7d2', '#d6c6ff', '#b3dcff', '#b9e8bf', '#ececea'];
export const NOTE_SIZE = { w: 200, h: 200 };
export const PAGE_SIZE = { w: 232, h: 280 };
const GAP = 24;

const topOf = (board: BoardId) => Math.max(0, ...get()[ITEMS[board]].map((i) => i.z));
/** A free place in the grid of post-its, for one that was made somewhere else. */
function freeSpot(board: BoardId) {
  const taken = get()[ITEMS[board]];
  const step = NOTE_SIZE.w + GAP;
  for (let i = 0; ; i++) {
    const [x, y] = [(i % 5) * step, Math.floor(i / 5) * step];
    if (!taken.some((t) => Math.abs(t.x - x) < step - 1 && Math.abs(t.y - y) < step - 1)) return { x, y };
  }
}
export const makeItem = (board: BoardId, item: Partial<Item> & Pick<Item, 'kind' | 'w' | 'h'>): Item => ({
  ...(item.x == null ? freeSpot(board) : { x: 0, y: 0 }),
  z: topOf(board) + 1,
  ...item,
  id: newId('i'),
  by: get().me,
  at: now(),
});
export const addItem = (board: BoardId, item: Parameters<typeof makeItem>[1]) => put(ITEMS[board], makeItem(board, item));

export function makePage(board: BoardId, at?: { x: number; y: number }) {
  const { me } = get();
  const blocks: Note['blocks'] = [{ k: newId('b'), t: 'p', x: '' }];
  return put(PAGES[board], { id: newId('n'), title: '', blocks, at: now(), up: now(), by: me, owner: me, ...at });
}
export const pageText = (n: Note) =>
  n.blocks
    .map((b) => b.x)
    .filter(Boolean)
    .join(' ');
/** Pages nobody has moved yet line up above the post-its, newest first. */
export function placePages(pages: Note[]) {
  let waiting = 0;
  return pages
    .toSorted((a, b) => (a.at < b.at ? 1 : -1))
    .map((n) => ({
      note: n,
      x: n.x ?? waiting++ * (PAGE_SIZE.w + GAP),
      y: n.y ?? -PAGE_SIZE.h - GAP * 5,
    }));
}

/* Undo. Every change on a board is a list of documents, each with how it was and how it is now. */
type Doc = Item | Note;
export interface Step {
  board: BoardId;
  id: string;
  from: Doc | null;
  to: Doc | null;
}
const isItem = (d: Doc): d is Item => 'kind' in d;
const KEPT = 100;
let done: Step[][] = [];
let undone: Step[][] = [];

function write(steps: Step[], side: 'from' | 'to') {
  for (const s of steps) {
    const next = s[side];
    const known = (s.from ?? s.to)!;
    const coll = (isItem(known) ? ITEMS : PAGES)[s.board];
    if (!next) drop(coll, s.id);
    else if (get()[coll].some((x) => x.id === s.id)) patch(coll, s.id, next);
    else put(coll, next as never);
  }
}
export function change(steps: Step[]) {
  if (!steps.length) return;
  write(steps, 'to');
  done = [...done, steps].slice(-KEPT);
  undone = [];
}
export function undo() {
  const steps = done.pop();
  if (!steps) return;
  write(steps, 'from');
  undone.push(steps);
}
export function redo() {
  const steps = undone.pop();
  if (!steps) return;
  write(steps, 'to');
  done.push(steps);
}
