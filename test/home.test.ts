// The home screen's own rules: where widgets go, and what work does to a pet.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Widget } from '../shared/model.ts';
import { firstWidgets, place, putAt, SPAN } from '../client/src/pages/home/grid.ts';
import { fed, later, moodOf } from '../shared/pet.ts';

const HOUR = 3_600_000;
const MONDAY = Date.parse('2026-12-21T09:00:00');
const at = (widgets: Widget[], id: string) => {
  const { x, y } = widgets.find((w) => w.id === id)!;
  return [x, y];
};
function noOverlap(widgets: Widget[], cols: number) {
  const cells = widgets.flatMap((w) => {
    const span = SPAN[w.size];
    assert(w.x >= 0 && w.x + span.w <= cols, `${w.id} is inside`);
    return Array.from({ length: span.w * span.h }, (_, i) => `${w.x + (i % span.w)},${w.y + Math.floor(i / span.w)}`);
  });
  assert.equal(new Set(cells).size, cells.length);
}

test('widgets never overlap, however narrow the screen', () => {
  for (const cols of [2, 3, 4, 5, 6, 7, 9, 12]) noOverlap(place(firstWidgets(cols), cols), cols);
});
test('a widget that is moved gets its cell, and the others make room', () => {
  const start = place(firstWidgets(6), 6);
  const next = putAt(start, 'date', { x: 2, y: 0 }, 6);
  assert.deepEqual(at(next, 'date'), [2, 0]);
  assert.deepEqual(at(next, 'projects'), at(start, 'projects'));
  assert.equal(next.length, start.length);
  noOverlap(next, 6);
  noOverlap(putAt(start, 'pet', { x: 40, y: -3 }, 6), 6);
});

test('a pet nobody feeds gets hungry, then thin', () => {
  const start = { full: 80, weight: 55 };
  const [day, week] = [24, 24 * 7].map((h) => later(start, MONDAY, MONDAY + h * HOUR));
  assert.equal(moodOf(day!), 'fine');
  assert.equal(moodOf(week!), 'starving');
  assert(week!.weight < day!.weight && day!.weight < 60);
  assert(later(start, MONDAY, MONDAY + 24 * 60 * HOUR).weight < 10);
});
test('looking twice gives the same pet as looking once', () => {
  const start = { full: 70, weight: 50 };
  const half = later(start, MONDAY, MONDAY + 10 * HOUR);
  const twice = later(half, MONDAY + 10 * HOUR, MONDAY + 30 * HOUR);
  const once = later(start, MONDAY, MONDAY + 30 * HOUR);
  assert(Math.abs(twice.full - once.full) < 0.01 && Math.abs(twice.weight - once.weight) < 0.01);
});
test('it hardly gets hungry at the weekend', () => {
  const saturday = Date.parse('2026-12-26T00:00:00');
  assert(later({ full: 80, weight: 50 }, saturday, saturday + 48 * HOUR).full > 60);
});
test('bigger work is a bigger meal, and it is never more than full', () => {
  const thin = { full: 10, weight: 20 };
  const [small, large] = [fed(thin, 1), fed(thin, 3)];
  assert(small.full > thin.full && large.full > small.full && large.weight > small.weight);
  assert.equal(fed({ full: 95, weight: 50 }, 3).full, 100);
});
