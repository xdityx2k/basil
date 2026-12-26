// How a pet lives: what a meal does, and what time does. Bigger work is a bigger meal.
import type { Size } from './model.ts';

export const SIZES: Record<Size, { name: string; food: number }> = {
  1: { name: 'Small', food: 14 },
  2: { name: 'Medium', food: 30 },
  3: { name: 'Large', food: 55 },
};

const HOUR = 3_600_000;
/** How much of its food a pet uses in an hour of a working day. A full one is empty after about three of them. */
const HUNGER = 100 / 72;
/** On Saturday and Sunday it rests, and needs far less. */
const AT_REST = 0.2;
/** How fast its body follows how well it eats: about half way in two days. */
const BODY = 0.0144;

export interface Body {
  /** 0 is starving, 100 is full. */
  full: number;
  /** 0 is very thin, 100 is round, 50 is just right. */
  weight: number;
}
const isWeekend = (at: number) => [0, 6].includes(new Date(at).getDay());

/** How a pet that was like `body` at `since` is doing at `to`, if nobody fed it in between. */
export function later({ full, weight }: Body, since: number, to: number): Body {
  // A pet nobody looked after for two months has long been as thin as it gets.
  for (let t = Math.max(since, to - 1440 * HOUR); t < to; t += HOUR) {
    const part = Math.min(1, (to - t) / HOUR);
    const pace = (isWeekend(t) ? AT_REST : 1) * part;
    full = Math.max(0, full - HUNGER * pace);
    weight += (full - weight) * BODY * pace;
  }
  return { full, weight };
}

/** What a pet becomes by eating a meal this big. Its body fills out a little at once, so you see that it helped. */
export function fed(b: Body, size: Size): Body {
  const { food } = SIZES[size];
  const full = Math.min(100, b.full + food);
  return { full, weight: b.weight + (full - b.weight) * food * 0.0026 };
}

export type Mood = 'starving' | 'hungry' | 'fine' | 'full';
export const moodOf = ({ full }: Body): Mood => (full < 12 ? 'starving' : full < 35 ? 'hungry' : full < 80 ? 'fine' : 'full');
