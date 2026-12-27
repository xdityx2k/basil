import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import type { Comment, Ticket } from '../shared/model.ts';
import { ofTicket } from '../client/src/data/todo.ts';

// What is open is kept in the address, and there is none here.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '' }, addEventListener: () => {} });
});

const ticket = (more: Partial<Ticket>) =>
  ({ id: 't', no: 'DSN-1', title: 'Icon', stage: 'feedback', who: 'me', at: '2026-01-01', ...more }) as Ticket;
const said = (who: string, at: string) => ({ id: at, who, at, text: 'Hello' }) as Comment;

test('a ticket is news when someone else wrote in it since you looked', () => {
  const words = [said('me', '2026-01-02'), said('mira', '2026-01-03')];
  assert.equal(ofTicket(ticket({}), words, 'me').unread, true);
  assert.equal(ofTicket(ticket({}), words, 'me').who, 'mira');
  assert.equal(ofTicket(ticket({}), words, 'me', '2026-01-03T12').unread, false);
  assert.equal(ofTicket(ticket({}), [said('me', '2026-01-04')], 'me').unread, false);
});

test('a ticket nobody picked up is news until you look, and a finished one never is', () => {
  assert.equal(ofTicket(ticket({ picked: null }), [], 'me').unread, true);
  assert.equal(ofTicket(ticket({ picked: null }), [], 'me', '2026-01-02').unread, false);
  const finished = ofTicket(ticket({ stage: 'done' }), [said('mira', '2026-01-03')], 'me');
  assert.deepEqual([finished.unread, finished.done], [false, true]);
});
test('answering in a ticket means you have read it', () => {
  const words = [said('mira', '2026-01-03'), said('me', '2026-01-04')];
  assert.equal(ofTicket(ticket({}), words, 'me').unread, false);
  assert.equal(ofTicket(ticket({}), [...words, said('mira', '2026-01-05')], 'me').unread, true);
});
