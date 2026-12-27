// The days of the calendar.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { firstOf, stepMonth, weekday, weeksOf } from '../client/src/data/time.ts';

test('a month is shown in whole weeks, from Monday to Sunday', () => {
  const january = weeksOf('2027-01-01');
  assert.deepEqual([january.length, january[0]![0], january.at(-1)!.at(-1)], [5, '2026-12-28', '2027-01-31']);
  // Four weeks exactly, and one that needs a sixth.
  assert.equal(weeksOf('2027-02-01').length, 4);
  assert.equal(weeksOf('2027-05-01').length, 6);
  assert(january.every((week) => week.length === 7 && weekday(week[0]!) === 0));
});
test('stepping through months crosses the end of a year', () => {
  assert.equal(stepMonth(firstOf('2026-12-27'), 1), '2027-01-01');
  assert.equal(stepMonth('2027-01-01', -1), '2026-12-01');
});
