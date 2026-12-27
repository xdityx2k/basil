// The arithmetic of a board: where it ends, and how large words can be.
import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { sheetFor } from '../client/src/pages/board/camera.ts';
import { sizeToFit } from '../client/src/pages/board/looks.ts';

vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '' }, addEventListener: () => {} });
});

const contains = (sheet: ReturnType<typeof sheetFor>, x: number, y: number) =>
  x >= sheet.x && x <= sheet.x + sheet.w && y >= sheet.y && y <= sheet.y + sheet.h;

test('a board has an end, with room around everything on it', () => {
  const empty = sheetFor([]);
  assert(contains(empty, 0, 0) && empty.w < 10_000 && empty.h < 10_000);
  const far = sheetFor([
    { x: 0, y: 0, w: 200, h: 200 },
    { x: 9000, y: -4000, w: 200, h: 200 },
  ]);
  assert(contains(far, -900, 1100) && contains(far, 10_100, -4900));
  assert(!contains(far, 12_000, 0));
});
test('a board does not grow for every pixel something moves', () => {
  const at = (x: number) =>
    sheetFor([
      { x: 0, y: 0, w: 6000, h: 200 },
      { x, y: 0, w: 200, h: 200 },
    ]).w;
  assert.equal(at(6010), at(6050));
});
test('words are as large as the post-it allows, and never cut in two', () => {
  const size = (text: string, side = 200) => sizeToFit(text, side, side, 64);
  assert(size('Hi') > size('A longer thought that needs a few lines'));
  assert(size('Hi', 400) >= size('Hi'));
  assert(size('Internationalisation') * 0.55 * 20 <= 200);
  assert.equal(size('word '.repeat(400)), 10);
});
