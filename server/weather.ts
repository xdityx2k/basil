// The weather from Open-Meteo, which is open source: use their server with a key, or run your own. They ask to be named.
import type { Config } from './config.ts';
import { Problem } from './db.ts';

type Sky = 'clear' | 'cloudy' | 'grey' | 'fog' | 'rain' | 'storm' | 'snow';
interface Answer {
  current?: { temperature_2m?: number; apparent_temperature?: number; is_day?: 0 | 1; weather_code?: number; wind_speed_10m?: number };
}
interface Weather {
  now: number;
  feels?: number;
  wind?: number;
  day: boolean;
  sky: Sky;
  phrase: string;
}
const CURRENT = 'temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m';
/** They work it out anew every quarter of an hour. */
const FRESH = 15 * 60_000;
const MOST_PLACES = 200;

/** The weather codes of the WMO, up to each number, in the few kinds of sky that Basil draws. */
const SKIES: [upTo: number, sky: Sky, phrase: string][] = [
  [0, 'clear', 'Clear'],
  [1, 'clear', 'Mostly clear'],
  [2, 'cloudy', 'Partly cloudy'],
  [3, 'grey', 'Cloudy'],
  [48, 'fog', 'Fog'],
  [57, 'rain', 'Drizzle'],
  [61, 'rain', 'Light rain'],
  [64, 'rain', 'Rain'],
  [67, 'rain', 'Heavy rain'],
  [77, 'snow', 'Snow'],
  [82, 'rain', 'Showers'],
  [86, 'snow', 'Snow showers'],
  [99, 'storm', 'Thunderstorms'],
];

export function weather({ weatherApi, weatherKey }: Config) {
  if (!weatherApi) return null;
  const kept = new Map<string, { at: number; weather: Weather }>();

  /** `at` is "19.07,72.87". */
  return async (at: string): Promise<Weather> => {
    const [, lat, lon] = /^(-?\d{1,2}(?:\.\d{1,2})?),(-?\d{1,3}(?:\.\d{1,2})?)$/.exec(at) ?? [];
    if (!lat || !lon || Math.abs(+lat) > 90 || Math.abs(+lon) > 180) throw new Problem(400, 'That isn’t a place.');
    const old = kept.get(at);
    if (old && Date.now() - old.at < FRESH) return old.weather;
    const query = new URLSearchParams({ latitude: lat, longitude: lon, current: CURRENT, ...(weatherKey && { apikey: weatherKey }) });
    const answer = await fetch(`${weatherApi}?${query}`, { signal: AbortSignal.timeout(15_000) })
      .then((r) => (r.ok ? (r.json() as Promise<Answer>) : null))
      .catch(() => null);
    const c = answer?.current;
    if (c?.temperature_2m == null) {
      if (old) return old.weather;
      throw new Problem(502, 'The weather didn’t answer. Try again later.');
    }
    const [, sky, phrase] = SKIES.find(([upTo]) => (c.weather_code ?? 0) <= upTo) ?? SKIES.at(-1)!;
    const next: Weather = {
      now: c.temperature_2m,
      feels: c.apparent_temperature,
      wind: c.wind_speed_10m == null ? undefined : Math.round(c.wind_speed_10m),
      day: c.is_day !== 0,
      sky,
      phrase,
    };
    kept.delete(at);
    kept.set(at, { at: Date.now(), weather: next });
    if (kept.size > MOST_PLACES) kept.delete(kept.keys().next().value!);
    return next;
  };
}
