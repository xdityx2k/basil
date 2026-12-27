// Your pet, what is on your home screen, and where the weather is for.
import { useState } from 'react';
import type { Pet } from '../../../../shared/model.ts';
import { HOME_PARTS, showPart, useHidden, useShown } from '../../data/home.ts';
import { adopt, sendHome, usePet } from '../../data/pet.ts';
import { useBasil } from '../../data/store.ts';
import { longDay } from '../../data/time.ts';
import { fillScreen } from '../../nav.ts';
import { Segments, Switch } from '../../parts/basics.tsx';
import { Adopt, WhichPet } from '../../pet/Adopt.tsx';
import { saysOf } from '../../pet/Living.tsx';
import { Meter } from '../../pet/PetPanel.tsx';
import { PlaceForm } from '../house/PlaceForm.tsx';
import { Option, Section } from './parts.tsx';

export function HomeAndPet() {
  const pet = usePet();
  const hidden = useHidden();
  return (
    <>
      {pet ? (
        <YourPet pet={pet} />
      ) : (
        <Section title="Your pet" about="It lives on the work you finish. Only you ever see it.">
          <Adopt />
        </Section>
      )}
      <Section title="On your home screen">
        {HOME_PARTS.filter((p) => p.id !== 'pet').map((p) => (
          <Option key={p.id} name={p.name} about={p.about}>
            <Switch on={!hidden.includes(p.id)} label={p.name} onClick={() => showPart(p.id, hidden.includes(p.id))} />
          </Option>
        ))}
      </Section>
      <Weather />
    </>
  );
}

const PLACES = [
  { id: 'out', name: 'Out and about' },
  { id: 'home', name: 'In its house' },
] as const;

function YourPet({ pet }: { pet: Pet }) {
  const shown = useShown('pet');
  const [name, setName] = useState<string>();
  const rename = () => {
    if (name?.trim()) adopt(pet.kind, name.trim());
    setName(undefined);
  };
  return (
    <Section title="Your pet" about="It lives on the work you finish. Only you ever see it.">
      <Option tall name="Which one">
        <WhichPet value={pet.kind} onChange={(kind) => adopt(kind, pet.name)} />
      </Option>
      <Option name="Name">
        <input
          className="inp"
          aria-label="Your pet’s name"
          maxLength={20}
          value={name ?? pet.name}
          onChange={(e) => setName(e.target.value)}
          onBlur={rename}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </Option>
      <Option name="Show it" about="Take a break from it without losing it.">
        <Switch on={shown} label="Show your pet" onClick={() => showPart('pet', !shown)} />
      </Option>
      {shown && (
        <Option name="Where it is" about="Out, it walks over every screen and jumps on what it finds.">
          <Segments label="Where it is" value={pet.home ? 'home' : 'out'} options={PLACES} onChange={(v) => sendHome(v === 'home')} />
        </Option>
      )}
      <Option name="How it is" about={`${saysOf(pet)}. With you since ${longDay(pet.born)}.`}>
        <Meter pet={pet} />
        <button type="button" className="btn sml" onClick={(e) => fillScreen('house', e.currentTarget)}>
          Visit
        </button>
      </Option>
    </Section>
  );
}

function Weather() {
  const place = useBasil((s) => s.prefs.find((p) => p.id === 'weather')?.place);
  const service = useBasil((s) => s.backend.weather);
  const [choosing, setChoosing] = useState(false);
  return (
    <Section title="Weather">
      <Option
        name="City"
        about={
          service ? 'The sky over the garden is the sky over here.' : 'No weather service is connected, so the garden follows the clock.'
        }
      >
        {service && !choosing && (
          <>
            <span className="mut">{place ?? 'Not chosen'}</span>
            <button type="button" className="btn sml" onClick={() => setChoosing(true)}>
              {place ? 'Change' : 'Choose'}
            </button>
          </>
        )}
        {choosing && <PlaceForm onDone={() => setChoosing(false)} />}
      </Option>
    </Section>
  );
}
