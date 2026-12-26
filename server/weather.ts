// The weather from MET Norway (api.met.no). Their terms: say who you are, ask no more often than they say, name them.
import type { Config } from './config.ts';
import { Problem } from './db.ts';

type Sky = 'clear' | 'cloudy' | 'grey' | 'fog' | 'rain' | 'storm' | 'snow';
interface Forecast {
  properties?: {
    timeseries?: {
      time: string;
      data: {
        instant: { details: { air_temperature?: number; relative_humidity?: number; wind_speed?: number } };
        next_1_hours?: { summary?: { symbol_code?: string } };
        next_6_hours?: { summary?: { symbol_code?: string } };
      };
    }[];
  };
}
interface Kept {
  /** Not to be asked again before this. */
  until: number;
  changed: string;
  forecast: Forecast;
}
const MOST_PLACES = 200;
const TEN_MINUTES = 600_000;

/** Their names for the sky, such as "lightrainshowers_day", in the few kinds Basil draws. */
function skyOf(code: string): { sky: Sky; phrase: string } {
  if (code.includes('thunder')) return { sky: 'storm', phrase: 'Thunderstorms' };
  if (code.includes('snow')) return { sky: 'snow', phrase: 'Snow' };
  if (code.includes('sleet')) return { sky: 'snow', phrase: 'Sleet' };
  if (code.includes('rain'))
    return { sky: 'rain', phrase: code.startsWith('light') ? 'Light rain' : code.startsWith('heavy') ? 'Heavy rain' : 'Rain' };
  if (code.startsWith('fog')) return { sky: 'fog', phrase: 'Fog' };
  if (code.startsWith('cloudy')) return { sky: 'grey', phrase: 'Cloudy' };
  if (code.startsWith('partlycloudy')) return { sky: 'cloudy', phrase: 'Partly cloudy' };
  return { sky: 'clear', phrase: code.startsWith('fair') ? 'Mostly clear' : 'Clear' };
}

const isLight = (lon: number, now = new Date()) => {
  const hour = (now.getUTCHours() + lon / 15 + 24) % 24;
  return hour >= 6 && hour < 19;
};

export function weather(cfg: Config) {
  if (!cfg.weatherContact) return null;
  const kept = new Map<string, Kept>();

  async function forecastFor(lat: string, lon: string) {
    const key = `${lat},${lon}`;
    const old = kept.get(key);
    if (old && Date.now() < old.until) return old.forecast;
    const r = await fetch(`${cfg.weatherApi}?lat=${lat}&lon=${lon}`, {
      headers: { 'user-agent': `Basil/8 ${cfg.weatherContact}`, ...(old?.changed && { 'if-modified-since': old.changed }) },
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!r || (!r.ok && r.status !== 304)) {
      if (old) return old.forecast;
      throw new Problem(502, 'The weather didn’t answer. Try again later.');
    }
    const next: Kept = {
      until: Math.max(Date.parse(r.headers.get('expires') ?? '') || 0, Date.now() + TEN_MINUTES),
      changed: r.headers.get('last-modified') ?? '',
      forecast: r.status === 304 && old ? old.forecast : ((await r.json()) as Forecast),
    };
    kept.delete(key);
    kept.set(key, next);
    if (kept.size > MOST_PLACES) kept.delete(kept.keys().next().value!);
    return next.forecast;
  }

  /** `at` is "19.07,72.87". */
  return async (at: string) => {
    const [, lat, lon] = /^(-?\d{1,2}(?:\.\d{1,2})?),(-?\d{1,3}(?:\.\d{1,2})?)$/.exec(at) ?? [];
    if (!lat || !lon || Math.abs(+lat) > 90 || Math.abs(+lon) > 180) throw new Problem(400, 'That isn’t a place.');
    const hours = (await forecastFor(lat, lon)).properties?.timeseries ?? [];
    // The last hour that has begun.
    const hour = hours.findLast((h) => Date.parse(h.time) <= Date.now()) ?? hours[0];
    const now = hour?.data.instant.details;
    if (!hour || now?.air_temperature == null) throw new Problem(502, 'There’s no weather for that place right now.');
    const code = (hour.data.next_1_hours ?? hour.data.next_6_hours)?.summary?.symbol_code ?? '';
    return {
      now: now.air_temperature,
      ...skyOf(code),
      // Under thick cloud they don't say, so the sun is worked out from the place's own noon.
      day: code.endsWith('_day') || (!code.endsWith('_night') && isLight(+lon)),
      humidity: now.relative_humidity,
      wind: now.wind_speed == null ? undefined : Math.round(now.wind_speed * 3.6),
    };
  };
}
