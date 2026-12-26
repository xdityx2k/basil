import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Letter, Message } from '../shared/model.ts';
import { threadsOf } from '../client/src/data/threads.ts';

const letter = (id: string, who: string, at: string, more: Partial<Letter> = {}): Letter => ({
  id,
  chat: 'talk',
  who,
  people: ['me', 'mira'],
  text: id,
  at,
  ...more,
});
const message: Message = { id: 'm', who: 'mira', src: 'WhatsApp', text: 'New icon?', order: 1 };

test('a conversation is as new as its last message, and unread until you have seen it', () => {
  const letters = [letter('b', 'mira', '2026-01-02'), letter('a', 'me', '2026-01-01', { subject: 'Icons' })];
  const [t] = threadsOf(letters, [], [], 'me');
  assert.deepEqual([t!.subject, t!.text, t!.people, t!.unread], ['Icons', 'b', ['mira'], true]);
  assert.equal(threadsOf(letters, [], [{ id: 'talk', seen: '2026-01-02' }], 'me')[0]!.unread, false);
  assert.equal(threadsOf([letters[1]!], [], [], 'me')[0]!.unread, false, 'your own words are never news');
});
test('an answer brings an archived conversation back', () => {
  const marks = [{ id: 'talk', done: '2026-01-01T12' }];
  assert.equal(threadsOf([letter('a', 'mira', '2026-01-01')], [], marks, 'me')[0]!.archived, true);
  assert.equal(threadsOf([letter('a', 'mira', '2026-01-01'), letter('b', 'mira', '2026-01-02')], [], marks, 'me')[0]!.archived, false);
});
test('conversations you are not in never show', () => {
  assert.equal(threadsOf([letter('a', 'mira', '2026-01-01', { people: ['mira', 'kabir'] })], [], [], 'me').length, 0);
});
test('a message that became a ticket is dealt with for everyone', () => {
  assert.equal(threadsOf([], [message], [], 'me')[0]!.archived, false);
  assert.equal(threadsOf([], [{ ...message, made: 'dsn-1' }], [], 'me')[0]!.archived, true);
});
