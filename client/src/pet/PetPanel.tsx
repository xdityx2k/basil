// What opens when you click your pet: how it is doing, and what you finished for it to eat.
import { useEffect, useRef, useState } from 'react';
import type { Pet } from '../../../shared/model.ts';
import { moodOf } from '../../../shared/pet.ts';
import { bodyNow, sendHome, type Dish } from '../data/pet.ts';
import { leaveFull, useUi } from '../nav.ts';
import { cx, IconButton } from '../parts/basics.tsx';
import { Adopt } from './Adopt.tsx';
import { PET_KINDS } from './kinds.ts';
import { saysOf } from './Living.tsx';
import { Report } from './Report.tsx';

export const PANEL = 330;
export interface PanelPlace {
  left: number;
  top?: number;
  bottom?: number;
}
interface Props {
  pet: Pet;
  at: PanelPlace;
  onFeed: (d: Dish) => void;
  onClose: () => void;
}

/** How full it is. */
export function Meter({ pet }: { pet: Pet }) {
  const body = bodyNow(pet);
  return (
    <span
      className={cx('meter', moodOf(body))}
      role="meter"
      aria-label="How full"
      aria-valuenow={Math.round(body.full)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <i style={{ transform: `scaleX(${body.full / 100})` }} />
    </span>
  );
}

export function PetPanel({ pet, at, onFeed, onClose }: Props) {
  const [changing, setChanging] = useState(false);
  const inHouse = useUi((s) => s.full?.what === 'house');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      const inside = box.current?.contains(e.target as Node) || (e.target as Element).closest('.pet-touch');
      if (!inside) onClose();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  });
  return (
    <div
      ref={box}
      className="pet-panel glass"
      role="dialog"
      aria-label={pet.name}
      style={{ width: PANEL, ...at }}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}
    >
      <header className="row">
        <span className="grow">
          <b>{pet.name}</b>
          <span className="mut">{saysOf(pet)}</span>
        </span>
        <IconButton icon="edit" size={17} label="Change your pet" onClick={() => setChanging(!changing)} />
        {inHouse ? (
          <button
            type="button"
            className="btn sml"
            onClick={() => {
              sendHome(false);
              leaveFull();
            }}
          >
            Let out
          </button>
        ) : (
          <button type="button" className="btn sml" onClick={() => sendHome(true)}>
            Send home
          </button>
        )}
      </header>
      <Meter pet={pet} />
      {changing ? <Adopt onDone={() => setChanging(false)} /> : <Report food={PET_KINDS[pet.kind].food} onFeed={onFeed} />}
    </div>
  );
}
