// Choosing a pet, in its house the first time, and from the pet itself or the settings after that.
import { useState, type FormEvent } from 'react';
import { PETS, type PetKind } from '../../../shared/model.ts';
import { adopt, usePet } from '../data/pet.ts';
import { PET_KINDS } from './kinds.ts';

export const WhichPet = ({ value, onChange }: { value: PetKind; onChange: (kind: PetKind) => void }) => (
  <div className="four" role="radiogroup" aria-label="Which pet">
    {PETS.map((k) => (
      <button type="button" key={k} role="radio" aria-checked={k === value} aria-label={PET_KINDS[k].name} onClick={() => onChange(k)}>
        <img src={`pets/${k}.webp`} alt="" draggable={false} />
      </button>
    ))}
  </div>
);

export function Adopt({ onDone }: { onDone?: () => void }) {
  const old = usePet();
  const [kind, setKind] = useState<PetKind>(old?.kind ?? 'dog');
  const [name, setName] = useState(old?.name ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    adopt(kind, name.trim() || PET_KINDS[kind].called);
    onDone?.();
  };
  return (
    <form className="adopt" onSubmit={save}>
      <WhichPet value={kind} onChange={setKind} />
      <div className="row">
        <input
          className="inp grow"
          aria-label="Its name"
          placeholder={PET_KINDS[kind].called}
          maxLength={20}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn pri">{old ? 'Save' : 'Adopt'}</button>
      </div>
    </form>
  );
}
