// Boards to start from, so a workshop doesn't begin with drawing boxes.
import type { Item } from '../../../../shared/model.ts';
import { addBoard, addItem, NOTE_SIZE } from '../../data/board.ts';

type Start = Parameters<typeof addItem>[1];
const section = (n: number, text: string, c: number): Start => ({ kind: 'section', x: n * 700, y: 0, w: 660, h: 720, c, text });
const note = (n: number, row: number, text: string, c: number): Start => ({
  kind: 'note',
  x: n * 700 + 28,
  y: 80 + row * 224,
  ...NOTE_SIZE,
  c,
  text,
});
const title = (text: string): Start => ({ kind: 'text' as Item['kind'], x: 0, y: -90, w: 0, h: 0, text });

export const TEMPLATES: { id: string; name: string; about: string; start: Start[] }[] = [
  { id: 'blank', name: 'New board', about: 'An empty wall', start: [] },
  {
    id: 'critique',
    name: 'Design critique',
    about: 'What works, what doesn’t, what next',
    start: [
      title('Design critique'),
      section(0, 'What works', 5),
      section(1, 'What doesn’t yet', 1),
      section(2, 'Try next', 4),
      note(0, 0, 'Say what it does for the person using it', 5),
      note(1, 0, 'One thing on each post-it', 1),
      note(2, 0, 'Start with a verb', 4),
    ],
  },
  {
    id: 'retro',
    name: 'Sprint retro',
    about: 'Keep, stop and start',
    start: [title('Sprint retro'), section(0, 'Keep doing', 5), section(1, 'Stop doing', 1), section(2, 'Start doing', 3)],
  },
];
export function makeFrom({ id, name, start }: (typeof TEMPLATES)[number]) {
  const board = addBoard(id === 'blank' ? {} : { name });
  start.forEach((item) => addItem(board.id, item));
  return board;
}
