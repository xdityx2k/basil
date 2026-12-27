// How a conversation about a design is put together.
import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import type { Comment, Feedback, Round } from '../shared/model.ts';
import { chaptersOf, postsOf, saidIn } from '../client/src/data/talk.ts';

vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '' }, addEventListener: () => {} });
});

const comment = (id: string, day: number, more: Partial<Comment> = {}) =>
  ({ id, t: 'icon', who: 'mira', text: id, at: `2026-01-0${day}`, ...more }) as Comment;
const feedback = (id: string, day: number, r: string) => ({ id, t: 'icon', r, who: 'mira', text: id, at: `2026-01-0${day}` }) as Feedback;
const round = (id: string, day: number) => ({ id, t: 'icon', title: id, at: `2026-01-0${day}` }) as Round;

test('an answer sits under what it answers, and so does an answer to that', () => {
  const posts = postsOf(
    [feedback('logo', 2, 'one')],
    [comment('later', 5, { re: 'sooner' }), comment('sooner', 3, { re: 'logo' }), comment('else', 4)],
  );
  assert.deepEqual(
    posts.map((p) => [p.id, p.replies.map((r) => r.id)]),
    [
      ['logo', ['sooner', 'later']],
      ['else', []],
    ],
  );
  assert.equal(saidIn(posts), 4);
});
test('an answer to something that was removed stands by itself', () => {
  assert.deepEqual(
    postsOf([], [comment('left', 2, { re: 'gone' })]).map((p) => p.id),
    ['left'],
  );
});
test('each revision is a chapter, and what has no revision joins the one of its time', () => {
  const rounds = [round('one', 2), round('two', 4)];
  const chapters = chaptersOf(rounds, [feedback('late', 6, 'one')], [comment('before', 1), comment('during', 3), comment('after', 5)]);
  assert.deepEqual(
    chapters.map((c) => [c.round?.id, c.posts.map((p) => p.id)]),
    [
      [undefined, ['before']],
      ['one', ['during', 'late']],
      ['two', ['after']],
    ],
  );
});
