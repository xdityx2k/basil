// The four animals you can choose from. Their bodies are in public/pets, made by tools/pets.py.
import type { PetKind } from '../../../shared/model.ts';

export const PET_KINDS: Record<PetKind, { name: string; called: string; food: string }> = {
  dog: { name: 'Dog', called: 'Biscuit', food: '🍖' },
  cat: { name: 'Cat', called: 'Miso', food: '🐟' },
  fox: { name: 'Fox', called: 'Maple', food: '🍗' },
  rabbit: { name: 'Rabbit', called: 'Mochi', food: '🥕' },
};
