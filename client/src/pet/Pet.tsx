// Your pet, out and about. It walks over whatever you are doing, wherever there is something to stand on.
import { useMemo } from 'react';
import { useDark } from '../data/look.ts';
import { useShown } from '../data/home.ts';
import { usePet } from '../data/pet.ts';
import { useUi } from '../nav.ts';
import { useWide } from '../parts/wide.ts';
import { Living, type Light } from './Living.tsx';
import { screenWorld } from './world.ts';

const LAMP: Light = { light: 0.86, tint: [1, 0.97, 0.93] };

export default function Pet() {
  const pet = usePet();
  const shown = useShown('pet');
  const visiting = useUi((s) => s.full?.what === 'house');
  const wide = useWide();
  const world = useMemo(screenWorld, [wide]);
  const dark = useDark();
  if (!pet || !shown || pet.home || visiting) return null;
  return <Living pet={pet} world={world} light={dark ? LAMP : undefined} />;
}
