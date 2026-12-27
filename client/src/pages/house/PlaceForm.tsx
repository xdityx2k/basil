// Where the weather is for. Some services know cities by name, others only need to know where this device is.
import { useState, type FormEvent } from 'react';
import { friendly, useBasil, type Place } from '../../data/store.ts';
import { Symbol } from '../../parts/icons.tsx';
import { savePlace, whereIAm } from './weather.ts';

export function PlaceForm({ onDone }: { onDone?: () => void }) {
  const find = useBasil((s) => s.backend.weather?.find);
  const [found, setFound] = useState<Place[]>();
  const [says, setSays] = useState('');
  const attempt = async (work: () => Promise<void>) => {
    setSays('Looking');
    await work().then(
      () => setSays(''),
      (e) => setSays(friendly(e, 'That didn’t work. Try again.')),
    );
  };
  const choose = (p: Place) => {
    savePlace(p);
    onDone?.();
  };
  if (!find)
    return (
      <div className="place-form">
        <button type="button" className="btn" onClick={() => attempt(async () => choose(await whereIAm()))}>
          <Symbol name="place" size={15} />
          Use my location
        </button>
        <small role="status">{says}</small>
      </div>
    );
  const search = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const words = String(new FormData(e.currentTarget).get('city')).trim();
    if (words) void attempt(async () => setFound(await find(words)));
  };
  return (
    <form className="place-form" onSubmit={search}>
      <input className="inp" name="city" placeholder="Your city" aria-label="Your city" enterKeyHint="search" autoComplete="off" />
      {found && found.length > 0 && (
        <ul>
          {found.slice(0, 4).map((p) => (
            <li key={p.key}>
              <button type="button" className="mi" onClick={() => choose(p)}>
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <small role="status">{found && !found.length ? 'No such place. Try another name.' : says}</small>
    </form>
  );
}
