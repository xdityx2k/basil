import type { Person, Who } from '../../../shared/model.ts';
import { useBasil, type State } from './store.ts';

const TINTS = ['#c9dbf2', '#f3d5c8', '#cfe5cf', '#e1d5f2', '#f1dfb4', '#c8e4e3', '#f0cfdb'];

export function personIn(people: State['people'], who: Who) {
  if (!who) return { id: '', name: 'No one yet', first: 'No one yet', tint: 'transparent', team: undefined, named: false };
  const p = people.find((x) => x.id === who || (x.uid && x.uid === who));
  const name = p?.name || (p ? '' : who) || 'Someone';
  const tint = /^#[0-9a-f]{6}$/i.test(p?.color ?? '')
    ? p!.color!
    : TINTS[[...who].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length]!;
  return { id: p?.id ?? who, team: p?.team, name, first: name.split(' ')[0]!, tint, named: !!(p?.name || (!p && who)) };
}
/** Someone who can be given tickets. */
export const isDesigner = (p: Person) => !p.off && (p.role === 'admin' || p.access?.tickets === 2);
/** Looks people up by id. Redraws only when the team changes. */
export function usePerson() {
  const people = useBasil((s) => s.people);
  return (who: Who) => personIn(people, who);
}
