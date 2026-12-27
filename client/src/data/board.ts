// Boards: one that is only yours, and any number that are shared. Post-its, text, shapes, connectors, pen lines, stickers and
// pictures are items. Longer notes are pages, and lie on the same boards.
import { useMemo } from 'react';
import { levelOn, TEAM_BOARD, type BoardDoc, type Item, type Note } from '../../../shared/model.ts';
import { drop, get, put, useActor, useBasil } from './store.ts';
import { now } from './time.ts';
import { newId } from './work.ts';

/** Your own board. Its things are kept with your private tasks, so nobody else can open them. */
export const MINE = 'mine';
export const itemsColl = (board: string) => (board === MINE ? 'myitems' : 'items');
export const pagesColl = (board: string) => (board === MINE ? 'mynotes' : 'notes');
const boardOfDoc = (d: { b?: string }) => d.b || TEAM_BOARD.id;
export const itemsOn = (board: string): Item[] => (board === MINE ? get().myitems : get().items.filter((i) => boardOfDoc(i) === board));
export const pagesOn = (board: string): Note[] => (board === MINE ? get().mynotes : get().notes.filter((n) => boardOfDoc(n) === board));
/** What ties a new thing to its board. */
export const onBoard = (board: string) => (board === MINE ? {} : { b: board });

export function useThings(board: string) {
  const items = useBasil((s) => s[itemsColl(board)]);
  const pages = useBasil((s) => s[pagesColl(board)]);
  return useMemo(() => {
    const here = (d: { b?: string }) => board === MINE || boardOfDoc(d) === board;
    return { items: items.filter(here), pages: pages.filter(here) };
  }, [items, pages, board]);
}
/** The board something is on. Null until it has arrived. */
export function boardWith(id: string): string | null {
  const { myitems, mynotes, items, notes } = get();
  if ([...myitems, ...mynotes].some((x) => x.id === id)) return MINE;
  const found = [...items, ...notes].find((x) => x.id === id);
  return found ? boardOfDoc(found) : null;
}

/** Every shared board you may open, the team's first. */
export function useBoards() {
  const boards = useBasil((s) => s.boards);
  const me = useActor();
  return useMemo(() => {
    const all = boards.some((b) => b.id === TEAM_BOARD.id) ? boards : [TEAM_BOARD, ...boards];
    return all
      .map((board) => ({ board, level: levelOn(me, board) }))
      .filter((b) => b.level > 0)
      .sort((a, b) => Number(b.board.id === TEAM_BOARD.id) - Number(a.board.id === TEAM_BOARD.id) || (a.board.at < b.board.at ? 1 : -1));
  }, [boards, me]);
}
export const addBoard = (more: Partial<BoardDoc> = {}) =>
  put('boards', { name: 'New board', open: 'edit', people: {}, ...more, id: newId('b'), at: now(), by: get().me });
/** Changes a board. The team's own is only written down once something about it changes. */
export const saveBoard = (board: BoardDoc, change: Partial<BoardDoc>) => put('boards', { ...board, ...change });
export function removeBoard(board: BoardDoc) {
  const [items, pages] = [itemsOn(board.id), pagesOn(board.id)];
  items.forEach((i) => drop('items', i.id));
  pages.forEach((n) => drop('notes', n.id));
  drop('boards', board.id);
  return () => {
    put('boards', board);
    items.forEach((i) => put('items', i));
    pages.forEach((n) => put('notes', n));
  };
}

/** Post-it colours. The first is what a new one gets. */
export const PAPERS = ['#ffe278', '#ffc2a8', '#ffb7d2', '#d6c6ff', '#b3dcff', '#b9e8bf', '#ececea'];
export const NOTE_SIZE = { w: 200, h: 200 };
export const PAGE_SIZE = { w: 232, h: 280 };
const GAP = 24;

/** A free place in the grid of post-its, for one that was made somewhere else. */
function freeSpot(board: string) {
  const taken = itemsOn(board);
  const step = NOTE_SIZE.w + GAP;
  for (let i = 0; ; i++) {
    const [x, y] = [(i % 5) * step, Math.floor(i / 5) * step];
    if (!taken.some((t) => Math.abs(t.x - x) < step - 1 && Math.abs(t.y - y) < step - 1)) return { x, y };
  }
}
export function makeItem(board: string, item: Partial<Item> & Pick<Item, 'kind' | 'w' | 'h'>): Item {
  const top = Math.max(0, ...itemsOn(board).map((i) => i.z));
  return {
    ...(item.x == null ? freeSpot(board) : { x: 0, y: 0 }),
    // Sections always lie under everything else.
    z: item.kind === 'section' ? 0 : top + 1,
    ...item,
    ...onBoard(board),
    id: newId('i'),
    by: get().me,
    at: now(),
  };
}
export const addItem = (board: string, item: Parameters<typeof makeItem>[1]) => put(itemsColl(board), makeItem(board, item));

export function makePage(board: string, at?: { x: number; y: number }) {
  const { me } = get();
  const blocks: Note['blocks'] = [{ k: newId('b'), t: 'p', x: '' }];
  return put(pagesColl(board), {
    id: newId('n'),
    title: '',
    blocks,
    at: now(),
    up: now(),
    by: me,
    owner: me,
    ...onBoard(board),
    ...at,
  });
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
  board: string;
  id: string;
  from: Doc | null;
  to: Doc | null;
}
const isItem = (d: Doc): d is Item => 'kind' in d;
const KEPT = 100;
let done: Step[][] = [];
let undone: Step[][] = [];

function write(steps: Step[], side: 'from' | 'to') {
  // Going back starts with what was done last.
  for (const s of side === 'from' ? steps.toReversed() : steps) {
    const next = s[side];
    const known = (s.from ?? s.to)!;
    const coll = (isItem(known) ? itemsColl : pagesColl)(s.board);
    if (next) put(coll, next as never);
    else drop(coll, s.id);
  }
}
/** `joined` makes it one with the change before it, so both are undone together. */
export function change(steps: Step[], joined?: boolean) {
  if (!steps.length) return;
  write(steps, 'to');
  const before = joined ? done.pop() : undefined;
  done = [...done, before ? [...before, ...steps] : steps].slice(-KEPT);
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
