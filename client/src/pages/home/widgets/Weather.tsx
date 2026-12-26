// The weather where you are. Without a weather service, it still shows the time of day.
import { useEffect, useState } from 'react';
import { friendly, Friendly, put, useBasil, type Backend, type Place, type Sky, type Weather } from '../../../data/store.ts';
import { cx } from '../../../parts/basics.tsx';
import { Symbol } from '../../../parts/icons.tsx';
import type { BodyProps } from '../kinds.tsx';

const FRESH = 20 * 60_000;
/** The last answer, kept while Basil is open, so coming home shows it at once. */
let last: { key: string; at: number; weather: Weather } | undefined;

const usePlace = (): Place | undefined => {
  const pref = useBasil((s) => s.prefs.find((p) => p.id === 'weather'));
  return pref?.key ? { key: pref.key, name: pref.place ?? '' } : undefined;
};
const savePlace = ({ name, key }: Place) => put('prefs', { id: 'weather', place: name, key });

function useWeather(on: boolean, place?: Place) {
  const service = useBasil((s) => s.backend.weather);
  const [got, setGot] = useState<{ key: string; weather?: Weather; problem?: string } | undefined>(last);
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
  return got?.key === key ? got : undefined;
}

export function WeatherWidget({ on, size }: BodyProps) {
  const place = usePlace();
  const service = useBasil((s) => s.backend.weather);
  const got = useWeather(on, place);
  const [choosing, setChoosing] = useState(false);
  const w = got?.weather;
  const hour = new Date().getHours();
  const day = w?.day ?? (hour >= 6 && hour < 19);
  return (
    <div className={cx('sky', w?.sky ?? 'clear', !day && 'night')}>
      <SkyArt sky={w?.sky ?? 'clear'} day={day} />
      {service && (choosing || !place) ? (
        <Choose
          service={service}
          onPick={(p) => {
            savePlace(p);
            setChoosing(false);
          }}
        />
      ) : (
        <>
          <button
            type="button"
            className="where one"
            disabled={!service}
            title={service && 'Change the place'}
            onClick={() => setChoosing(true)}
          >
            {place && service ? place.name : 'Now'}
          </button>
          <b className="deg">
            {w ? `${Math.round(w.now)}°` : service ? '–' : new Date().toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}
          </b>
          <span className="phrase">{w?.phrase ?? got?.problem ?? (service ? 'Looking outside' : partOf(hour))}</span>
          {size === 'm' && w?.feels != null && <span className="feels">Feels like {Math.round(w.feels)}°</span>}
          {w && service && (
            <a className="credit" href={service.credit.url} target="_blank" rel="noreferrer">
              {service.credit.name}
            </a>
          )}
        </>
      )}
    </div>
  );
}

const partOf = (hour: number) => (hour < 6 || hour >= 22 ? 'Night' : hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening');

function Choose({ service, onPick }: { service: NonNullable<Backend['weather']>; onPick: (p: Place) => void }) {
  const [found, setFound] = useState<Place[]>();
  const [says, setSays] = useState('');
  const attempt = async (work: () => Promise<void>) => {
    setSays('Looking');
    await work().then(
      () => setSays(''),
      (e) => setSays(friendly(e, 'That didn’t work. Try again.')),
    );
  };
  if (!service.find)
    return (
      <div className="choose">
        <b>Weather</b>
        <button type="button" className="btn sml" onClick={() => attempt(async () => onPick(await whereIAm()))}>
          <Symbol name="place" size={15} />
          Use my location
        </button>
        <small role="status">{says}</small>
      </div>
    );
  return (
    <form
      className="choose"
      onSubmit={(e) => {
        e.preventDefault();
        const words = String(new FormData(e.currentTarget).get('city')).trim();
        if (words) void attempt(async () => setFound(await service.find!(words)));
      }}
    >
      <b>Weather</b>
      <input name="city" placeholder="Your city" aria-label="Your city" enterKeyHint="search" autoComplete="off" />
      {found?.slice(0, 2).map((p) => (
        <button type="button" className="one" key={p.key} onClick={() => onPick(p)}>
          {p.name}
        </button>
      ))}
      <small role="status">{found && !found.length ? 'No such place. Try another name.' : says}</small>
    </form>
  );
}
/** Rounded to about a kilometre: enough for the weather, and no more than it needs to know. */
const whereIAm = () =>
  new Promise<Place>((done, failed) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => done({ name: 'Here', key: `${coords.latitude.toFixed(2)},${coords.longitude.toFixed(2)}` }),
      () => failed(new Friendly('This browser didn’t share where you are.')),
      { timeout: 15_000, maximumAge: 3_600_000 },
    ),
  );

const DROPS = [12, 27, 41, 56, 70, 86];
function SkyArt({ sky, day }: { sky: Sky; day: boolean }) {
  const falling = sky === 'rain' || sky === 'storm' || sky === 'snow';
  return (
    <span className="scene" aria-hidden="true">
      {(sky === 'clear' || sky === 'cloudy') && <i className={day ? 'sun' : 'moon'} />}
      {sky !== 'clear' && <i className="cloud" />}
      {falling &&
        DROPS.map((x, i) => (
          <i key={x} className={sky === 'snow' ? 'flake' : 'drop'} style={{ left: `${x}%`, animationDelay: `${i * -0.37}s` }} />
        ))}
    </span>
  );
}
