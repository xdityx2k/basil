import { FACES, type FaceId, type Person, type Who } from '../../../shared/model.ts';
import { useBasil, type State } from './store.ts';

const TINTS = ['#c9dbf2', '#f3d5c8', '#cfe5cf', '#e1d5f2', '#f1dfb4', '#c8e4e3', '#f0cfdb'];
const add = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 0);

/** Whoever hasn't chosen a face gets one that nobody before them has. */
function faceIn(people: State['people'], p: Person | undefined, id: string): FaceId {
  if (p?.face) return p.face;
  const taken = new Set(people.map((x) => x.face));
  const free = FACES.filter((f) => !taken.has(f));
  const place = p ? people.filter((x) => !x.face).indexOf(p) : add(id);
  const from = free.length ? free : FACES;
  return from[place % from.length]!;
}

export function personIn(people: State['people'], who: Who) {
  if (!who) return { id: '', name: 'No one yet', first: 'No one yet', tint: 'transparent', face: undefined, team: undefined, named: false };
  const p = people.find((x) => x.id === who || (x.uid && x.uid === who));
  const name = p?.name || (p ? '' : who) || 'Someone';
  return {
    id: p?.id ?? who,
    team: p?.team,
    name,
    first: name.split(' ')[0]!,
    face: faceIn(people, p, who),
    /** The colour of their pointer on a board. */
    tint: /^#[0-9a-f]{6}$/i.test(p?.color ?? '') ? p!.color! : TINTS[add(who) % TINTS.length]!,
    named: !!(p?.name || (!p && who)),
  };
}
/** Someone who can be given tickets. */
export const isDesigner = (p: Person) => !p.off && (p.role === 'admin' || p.access?.tickets === 2);
/** Looks people up by id. Redraws only when the team changes. */
export function usePerson() {
  const people = useBasil((s) => s.people);
  return (who: Who) => personIn(people, who);
}
