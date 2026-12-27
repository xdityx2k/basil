// Choosing a pet, on the home screen the first time and from the pet itself after that.
import { useState, type CSSProperties, type FormEvent } from 'react';
import { PETS, type PetKind } from '../../../shared/model.ts';
import { adopt, usePet } from '../data/pet.ts';
import { MOVES, PET_KINDS } from './moves.ts';

export function Adopt({ onDone }: { onDone?: () => void }) {
  const old = usePet();
  const [kind, setKind] = useState<PetKind>(old?.kind ?? 'cat');
  const [name, setName] = useState(old?.name ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    adopt(kind, name.trim() || PET_KINDS[kind].called);
    onDone?.();
  };
  return (
    <form className="adopt" onSubmit={save}>
      <div className="four" role="radiogroup" aria-label="Which pet">
        {PETS.map((k) => (
          <button type="button" key={k} role="radio" aria-checked={k === kind} aria-label={PET_KINDS[k].name} onClick={() => setKind(k)}>
            <i style={{ '--of': MOVES.sit.pictures, backgroundImage: `url(pets/${k}-sit.webp)` } as CSSProperties} />
          </button>
        ))}
      </div>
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
