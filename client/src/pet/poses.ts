// Where an animal's joints are at every moment of a movement, seen from the side. Everything here is arithmetic on a few points:
// x goes towards the nose, z goes up, and the ground is at 0.
import type { PetKind } from '../../../shared/model.ts';

export type Move = 'walk' | 'sit' | 'stand' | 'eat' | 'sleep';
/** How long each movement takes, in milliseconds, before it begins again. */
export const LASTS: Record<Move, number> = { walk: 780, sit: 2600, stand: 2400, eat: 640, sleep: 3600 };

export type P = readonly [x: number, z: number];
type Leg = readonly [P, P, P, P];
export interface Joints {
  hip: P;
  chest: P;
  neck: P;
  head: P;
  snout: P;
  tail: P[];
  foreL: Leg;
  foreR: Leg;
  hindL: Leg;
  hindR: Leg;
}
/** The animal as it stands, from tools/pets.py. */
export interface Rest {
  joints: Omit<Joints, 'foreL' | 'foreR' | 'hindL' | 'hindR'> & { fore: Leg; hind: Leg };
  body: { chest: number; hip: number };
}
export interface Animal extends Rest {
  kind: PetKind;
}

const { sin, cos, PI, hypot, max, min } = Math;
const TAU = 2 * PI;
const moved = ([x, z]: P, dx = 0, dz = 0): P => [x + dx, z + dz];
const turned = ([x, z]: P, [ax, az]: P, a: number): P => [
  ax + (x - ax) * cos(a) - (z - az) * sin(a),
  az + (x - ax) * sin(a) + (z - az) * cos(a),
];
const far = (a: P, b: P) => hypot(a[0] - b[0], a[1] - b[1]);

/** Where the joint between two bones of a leg goes, when the ends are at a and c. */
function bend(a: P, c: P, upper: number, lower: number, way: number): P {
  const d = min(far(a, c), (upper + lower) * 0.999);
  const along = (upper ** 2 - lower ** 2 + d ** 2) / (2 * d);
  const off = Math.sqrt(max(upper ** 2 - along ** 2, 0)) * way;
  const [ux, uz] = [(c[0] - a[0]) / d, (c[1] - a[1]) / d];
  return [a[0] + ux * along - uz * off, a[1] + uz * along + ux * off];
}
/** A leg from its top down to a paw. `toe` tips the paw. */
function legTo(rest: Leg, top: P, foot: P, toe = 0): Leg {
  const [r0, r1, r2, r3] = rest;
  const ankle = turned(moved(foot, r2[0] - r3[0], r2[1] - r3[1]), foot, toe);
  const way = (r1[0] - r0[0]) * (r2[1] - r0[1]) - (r1[1] - r0[1]) * (r2[0] - r0[0]) < 0 ? 1 : -1;
  return [top, bend(top, ankle, far(r0, r1), far(r1, r2), way), ankle, foot];
}
const RESTING = 0.075;
/** The tail as a chain from the hip. `lift` turns all of it, `sway` bends it more towards the tip. */
function tailOf({ joints: j }: Rest, hip: P, lift: number, sway: number): P[] {
  let [at, turn, before] = [hip, lift, j.hip];
  return j.tail.map((p, i) => {
    turn += sway * (0.5 + 0.4 * i);
    const [x, z] = turned([p[0] - before[0], p[1] - before[1]], [0, 0], turn);
    before = p;
    // It rests on the ground when it gets there.
    at = [at[0] + x, max(at[1] + z, RESTING)];
    return at;
  });
}
/** Neck and head, turned around the chest and then around the neck. */
function headAt({ joints: j }: Rest, chest: P, nod = 0, lean = 0) {
  const [dx, dz] = [chest[0] - j.chest[0], chest[1] - j.chest[1]];
  const [neck, head, snout] = [j.neck, j.head, j.snout].map((p) => turned(moved(p, dx, dz), chest, lean)) as [P, P, P];
  return { neck, head: turned(head, neck, nod), snout: turned(snout, neck, nod) };
}
/** How far something has to turn down before it is at a height. */
function lowered(height: (turn: number) => number, to: number) {
  let turn = 0.3;
  while (height(turn) > to && turn > -1.5) turn -= 0.01;
  return turn;
}
/** What has to be worked out only once for each animal. */
const known = new WeakMap<Rest, Record<string, number>>();
function once(a: Rest, name: string, work: () => number) {
  let mine = known.get(a);
  if (!mine) known.set(a, (mine = {}));
  return (mine[name] ??= work());
}

const both = (leg: Leg, which: 'fore' | 'hind') => (which === 'fore' ? { foreL: leg, foreR: leg } : { hindL: leg, hindR: leg });
const still = ({ joints: j }: Rest) => ({ ...j, ...both(j.fore, 'fore'), ...both(j.hind, 'hind') }) as Joints;

/** Where a paw is in its step: pushing back along the ground, then swinging forward through the air. */
function stride(phase: number, reach: number, lift: number): [dx: number, dz: number, toe: number] {
  const STANCE = 0.62;
  const p = phase % 1;
  if (p < STANCE) return [reach * (0.5 - p / STANCE), 0, 0];
  const t = (p - STANCE) / (1 - STANCE);
  return [reach * (t * t * (3 - 2 * t) - 0.5), lift * sin(PI * t), -0.7 * sin(PI * t)];
}
/** How far it gets in one whole step, which is how fast it can go without its paws sliding. */
export const stepOf = (a: Animal) => (a.kind === 'rabbit' ? 0.95 : (0.5 * a.joints.hip[1]) / 0.62);

function walk(a: Animal, t: number): Joints {
  const j = a.joints;
  const bob = 0.012 * sin(2 * TAU * t);
  const [hip, chest] = [moved(j.hip, 0, bob), moved(j.chest, 0, -bob)];
  const paw = (rest: Leg, phase: number, dz: number) => {
    const [x, z, toe] = stride(t + phase, 0.5 * j.hip[1], 0.13);
    return legTo(rest, moved(rest[0], 0, dz), moved(rest[3], x, z), toe);
  };
  return {
    hip,
    chest,
    ...headAt(a, chest, 0.035 * sin(2 * TAU * t + 0.8)),
    tail: tailOf(a, hip, 0.05, 0.05 * sin(TAU * t)),
    hindL: paw(j.hind, 0, bob),
    hindR: paw(j.hind, 0.5, bob),
    foreL: paw(j.fore, 0.25, -bob),
    foreR: paw(j.fore, 0.75, -bob),
  };
}
/** How a rabbit gets about: the hind legs push, the body flies, and the front paws land first. */
function hop(a: Animal, t: number): Joints {
  const j = a.joints;
  const air = max(0, sin(TAU * (t - 0.18)));
  const swing = cos(TAU * (t - 0.18));
  const pitch = 0.2 * swing * (t > 0.1 && t < 0.75 ? 1 : 0.35);
  const middle: P = [(j.hip[0] + j.chest[0]) / 2, (j.hip[1] + j.chest[1]) / 2];
  const place = (p: P) => moved(turned(p, middle, pitch), 0, 0.15 * air);
  const [hip, chest] = [place(j.hip), place(j.chest)];
  const leg = (rest: Leg, dx: number, toe: number) => legTo(rest, place(rest[0]), moved(rest[3], dx, 0.17 * air), toe * air);
  return {
    hip,
    chest,
    ...headAt(a, chest, -pitch * 0.5),
    tail: tailOf(a, hip, 0, 0),
    ...both(leg(j.hind, -0.2 * swing + 0.05, -0.9), 'hind'),
    ...both(leg(j.fore, -0.18 * swing, 0.4), 'fore'),
  } as Joints;
}
function stand(a: Animal, t: number): Joints {
  const j = a.joints;
  const chest = moved(j.chest, 0, 0.007 * sin(TAU * t));
  return { ...still(a), chest, ...headAt(a, chest, 0.02 * sin(TAU * t + 1)), tail: tailOf(a, j.hip, 0.04, 0.05 * sin(TAU * t)) };
}
function sit(a: Animal, t: number): Joints {
  if (a.kind === 'rabbit') return stand(a, t);
  const j = a.joints;
  const low = a.body.hip * 0.98;
  const hip: P = [j.hip[0] + 0.2, low];
  const span = far(j.hip, j.chest);
  // The front legs stay straight, so the back is as steep as they are long.
  const steep = Math.asin(min((j.chest[1] - 0.02 - low) / span, 0.92));
  const chest: P = [hip[0] + span * cos(steep), low + span * sin(steep) + 0.006 * sin(TAU * t)];
  const knee = 0.62 * far(j.hind[0], j.hind[1]);
  const foot = j.hind[3][1];
  return {
    hip,
    chest,
    ...headAt(a, chest, 0.02 * sin(TAU * t + 1) - 0.04, 0.12),
    tail: tailOf(a, hip, a.kind === 'fox' ? 0.1 : 0.55, 0.03 * sin(TAU * t) - 0.1),
    ...both(legTo(j.fore, moved(chest, 0.02, -0.12), [chest[0] + 0.06, j.fore[3][1]]), 'fore'),
    ...both([moved(hip, 0.05, -0.02), [hip[0] + knee * 1.35, low + 0.12], [hip[0] + 0.02, foot * 1.7], [hip[0] + 0.27, foot]], 'hind'),
  } as Joints;
}
/** Down to the bowl, chewing. */
function eat(a: Animal, t: number): Joints {
  const j = a.joints;
  const drop = a.kind === 'rabbit' ? 0.03 : 0.1;
  const [chest, hip] = [moved(j.chest, 0.02, -drop), moved(j.hip, 0, -0.01)];
  // The neck bends until the nose is in the bowl.
  const lean = once(a, 'eat', () => lowered((v) => headAt(a, chest, -0.25, v).snout[1], 0.17));
  return {
    hip,
    chest,
    ...headAt(a, chest, -0.25 + 0.035 * sin(2 * TAU * t), lean),
    tail: tailOf(a, hip, 0.05, 0.06 * sin(TAU * t)),
    ...both(legTo(j.fore, moved(j.fore[0], 0.02, -drop), moved(j.fore[3], 0.05)), 'fore'),
    ...both(legTo(j.hind, moved(j.hind[0], 0, -0.01), j.hind[3]), 'hind'),
  } as Joints;
}
function sleep(a: Animal, t: number): Joints {
  const j = a.joints;
  const small = a.kind === 'rabbit';
  const lying: P = [j.chest[0], a.body.chest * 0.92];
  const hip: P = [j.hip[0], a.body.hip * 0.94];
  const chest = moved(lying, 0, 0.01 * sin(TAU * t));
  // The head comes to rest on the paws, and then the nose does.
  const lean = once(a, 'lean', () => lowered((v) => headAt(a, lying, 0, v).head[1], small ? 0.36 : 0.27));
  const nod = once(a, 'nod', () => lowered((v) => headAt(a, lying, v, lean).snout[1], small ? 0.26 : 0.15));
  const foot = j.fore[3][1];
  const [x, z] = chest;
  return {
    hip,
    chest,
    ...headAt(a, chest, nod, lean),
    tail: tailOf(a, hip, a.kind === 'fox' ? 0.1 : 0.45, 0.02 * sin(TAU * t) - 0.05),
    ...both(
      [
        [x + 0.02, z * 0.9],
        [x - 0.1, foot * 1.7],
        [x + 0.18, foot * 1.3],
        [x + 0.32, foot],
      ],
      'fore',
    ),
    ...both(
      [
        [hip[0] + 0.03, hip[1] * 0.95],
        [hip[0] + 0.27, hip[1]],
        [hip[0] - 0.02, foot * 1.8],
        [hip[0] + 0.24, foot],
      ],
      'hind',
    ),
  } as Joints;
}

const MOVES: Record<Move, (a: Animal, t: number) => Joints> = { walk, sit, stand, eat, sleep };
/** Where everything is, `t` of the way (0 to 1) through a movement. */
export const poseAt = (a: Animal, move: Move, t: number) => (move === 'walk' && a.kind === 'rabbit' ? hop : MOVES[move])(a, t);

const LEGS = ['foreL', 'foreR', 'hindL', 'hindR'] as const;
/** The same joints as one row of numbers, so two poses can be mixed. */
export function flat(j: Joints, into: Float32Array) {
  let i = 0;
  const add = (p: P) => {
    into[i++] = p[0];
    into[i++] = p[1];
  };
  [j.hip, j.chest, j.neck, j.head, j.snout].forEach(add);
  j.tail.forEach(add);
  for (const leg of LEGS) j[leg].forEach(add);
  return into;
}
export const NUMBERS = 50;
/** The two ends of each bone, as places in that row of numbers. In the order in which tools/pets.py names the bones. */
const [HIP, CHEST, NECK, HEAD, SNOUT, TAIL, LEG] = [0, 1, 2, 3, 4, 5, 9];
export const BONES: readonly [from: number, to: number][] = [
  [HIP, CHEST],
  [CHEST, NECK],
  [NECK, HEAD],
  [HEAD, SNOUT],
  [HIP, TAIL],
  ...[0, 1, 2].map((i): [number, number] => [TAIL + i, TAIL + i + 1]),
  ...LEGS.flatMap((_, leg) => [0, 1, 2].map((i): [number, number] => [LEG + leg * 4 + i, LEG + leg * 4 + i + 1])),
];
