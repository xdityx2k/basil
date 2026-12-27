// The weather where you are, for the sky over the garden.
import { useEffect, useState } from 'react';
import { useNow } from '../../data/clock.ts';
import { friendly, Friendly, put, useBasil, type Place, type Sky, type Weather } from '../../data/store.ts';

const FRESH = 20 * 60_000;
/** The last answer, kept while Basil is open, so coming home shows it at once. */
let last: { key: string; at: number; weather: Weather } | undefined;

const usePlace = (): Place | undefined => {
  const pref = useBasil((s) => s.prefs.find((p) => p.id === 'weather'));
  return pref?.key ? { key: pref.key, name: pref.place ?? '' } : undefined;
};
export const savePlace = ({ name, key }: Place) => put('prefs', { id: 'weather', place: name, key });

export interface Outside {
  sky: Sky;
  day: boolean;
  weather?: Weather;
  place?: Place;
  problem?: string;
}
/** What it is like outside. Without a weather service, or a place, it is clear and the clock says if it is day. */
export function useOutside(on: boolean): Outside {
  const place = usePlace();
  const service = useBasil((s) => s.backend.weather);
  const [got, setGot] = useState<{ key: string; weather?: Weather; problem?: string } | undefined>(last);
  const hour = new Date(useNow(300_000)).getHours();
  const key = place?.key;
  useEffect(() => {
    if (!on || !service || !key) return;
    let gone = false;
    const read = async () => {
      if (last?.key === key && Date.now() - last.at < FRESH) return setGot(last);
      try {
        const weather = await service.now({ key, name: '' });
        last = { key, at: Date.now(), weather };
        if (!gone) setGot(last);
      } catch (e) {
        if (!gone) setGot((old) => (old?.key === key && old.weather ? old : { key, problem: friendly(e, 'The weather didn’t answer.') }));
      }
    };
    void read();
    const timer = setInterval(read, FRESH);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [on, service, key]);
  const { weather, problem } = got?.key === key ? (got ?? {}) : {};
  return { sky: weather?.sky ?? 'clear', day: weather?.day ?? (hour >= 6 && hour < 19), weather, place, problem };
}

/** Rounded to about a kilometre: enough for the weather, and no more than it needs to know. */
export const whereIAm = () =>
  new Promise<Place>((done, failed) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => done({ name: 'Here', key: `${coords.latitude.toFixed(2)},${coords.longitude.toFixed(2)}` }),
      () => failed(new Friendly('This browser didn’t share where you are.')),
      { timeout: 15_000, maximumAge: 3_600_000 },
    ),
  );
