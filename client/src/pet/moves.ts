// How a pet moves: one strip of pictures for each movement, made by tools/pets.py. All of them face right.
import type { PetKind } from '../../../shared/model.ts';

/** One picture on screen. The ground is a little above its lower edge. */
export const WIDTH = 186;
export const HEIGHT = Math.round((WIDTH * 230) / 350);
export const GROUND = 7;

export type Move = 'walk' | 'sit' | 'stand' | 'eat' | 'sleep';
/** How many pictures there are, and how long they take together. */
export const MOVES: Record<Move, { pictures: number; ms: number }> = {
  walk: { pictures: 16, ms: 780 },
  sit: { pictures: 8, ms: 2600 },
  stand: { pictures: 8, ms: 2000 },
  eat: { pictures: 8, ms: 640 },
  sleep: { pictures: 8, ms: 3600 },
};
/** Pixels a second at which the paws don't slide. */
export const SPEED: Record<PetKind, number> = { cat: 54, dog: 54, fox: 54, rabbit: 74 };

export const PET_KINDS: Record<PetKind, { name: string; called: string; food: string }> = {
  cat: { name: 'Cat', called: 'Miso', food: '🐟' },
  dog: { name: 'Dog', called: 'Biscuit', food: '🍖' },
  rabbit: { name: 'Rabbit', called: 'Mochi', food: '🥕' },
  fox: { name: 'Fox', called: 'Maple', food: '🍗' },
};
