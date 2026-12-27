// The camera that photographed the record player, as numbers. With it the page can lay things flat on the table, like a label on the
// record, and knows which place on the table a finger touches. eye.json is written by tools/turntable.py. x is right, y is away, z is up.
import eye from './eye.json';

export type Point = [x: number, y: number, z: number];
/** The picture of the record player, in the page's own pixels. The whole scene is then scaled to where it is shown. */
export const WIDE = 1000;
export const HIGH = 750;
export const EYE = eye;

const [across, along, deep] = eye.eye as [number[], number[], number[]];
const times = (row: number[], [x, y, z]: Point, w = 1) => row[0]! * x + row[1]! * y + row[2]! * z + row[3]! * w;

/** Where a point is in the picture. */
export function see(p: Point) {
  const d = times(deep, p);
  return { x: (times(across, p) / d) * WIDE, y: (times(along, p) / d) * HIGH };
}
/** Lays a flat box of w by h pixels in the scene: from this corner, with its sides going this way. */
export function lay(corner: Point, right: Point, down: Point, w: number, h: number) {
  const column = (p: Point, part: number, isPlace = 0) => [
    (times(across, p, isPlace) * WIDE) / part,
    (times(along, p, isPlace) * HIGH) / part,
    0,
    times(deep, p, isPlace) / part,
  ];
  return `matrix3d(${[...column(right, w), ...column(down, h), 0, 0, 1, 0, ...column(corner, 1, 1)].join()})`;
}
/** The same for a square that lies on the table around a middle. */
export const flat = ([x, y, z]: Point, half: number, w: number) => lay([x - half, y + half, z], [2 * half, 0, 0], [0, -2 * half, 0], w, w);

/** Which place on the table, this high up, is seen at u and v: parts of the picture's width and height. */
export function touch(u: number, v: number, z: number) {
  const [a, b, c] = [0, 1, 2].map((i) => across[i]! - u * deep[i]!) as [number, number, number];
  const [d, e, f] = [0, 1, 2].map((i) => along[i]! - v * deep[i]!) as [number, number, number];
  const [p, q] = [u * deep[3]! - across[3]! - c * z, v * deep[3]! - along[3]! - f * z];
  const whole = a * e - b * d;
  return { x: (p * e - b * q) / whole, y: (a * q - p * d) / whole };
}

/* The arm */
const { pivot, centre, reach, rest, songs } = eye as typeof eye & { pivot: Point; centre: Point };
const degrees = (radians: number) => (radians * 180) / Math.PI;
const [dx, dy] = [centre[0] - pivot[0], centre[1] - pivot[1]];
const apart = Math.hypot(dx, dy);
const towards = (degrees(Math.atan2(dy, dx)) + 360) % 360;

/** How far the arm swings to put the needle in this groove. Whole numbers are the gaps between songs. */
export function swingTo(groove: number) {
  const n = Math.min(songs.length - 2, Math.floor(groove));
  const r = songs[n]! + (songs[n + 1]! - songs[n]!) * (groove - n);
  return rest - towards - degrees(Math.acos((apart ** 2 + reach ** 2 - r ** 2) / (2 * apart * reach)));
}
/** Which groove the needle is over when the arm has swung this far. Below 0 it is not over the music. */
export function grooveAt(swing: number) {
  const turn = ((rest - swing - towards) * Math.PI) / 180;
  const r = Math.sqrt(apart ** 2 + reach ** 2 - 2 * apart * reach * Math.cos(turn));
  if (r > songs[0]!) return (songs[0]! - r) * 4;
  const n = Math.max(
    0,
    songs.findIndex((from, i) => r <= from && r >= (songs[i + 1] ?? 0)),
  );
  return Math.min(songs.length - 1 - 0.02, n + (songs[n]! - r) / (songs[n]! - (songs[n + 1] ?? 0)));
}
/** How far the arm has swung when its head is at this place. */
export const swingAt = ({ x, y }: { x: number; y: number }) => rest - ((degrees(Math.atan2(y - pivot[1], x - pivot[0])) + 360) % 360);
