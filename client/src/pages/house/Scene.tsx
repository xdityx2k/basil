// The garden with the pet's house, under the sky that is really out there. Everything that moves in it is moved by the browser alone.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { Pet } from '../../../../shared/model.ts';
import { useWarm } from '../../data/pictures.ts';
import { cx } from '../../parts/basics.tsx';
import { Living, type Light } from '../../pet/Living.tsx';
import type { Walker } from '../../pet/walker.ts';
import { gardenIn } from './garden.ts';
import type { Outside } from './weather.ts';

const NIGHT: Light = { light: 0.66, tint: [0.86, 0.9, 1.08] };
const DULL: Light = { light: 0.86, tint: [0.94, 0.98, 1.03] };

interface Props {
  outside: Outside;
  /** Who is home. */
  pet?: Pet;
  full?: boolean;
  mind?: RefObject<Walker | null>;
  onLawn?: (x: number) => void;
  children?: ReactNode;
}
export function Scene({ outside: { sky, day }, pet, full, mind, onLawn, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const garden = useMemo(
    () => size?.width && gardenIn(size, full ? Math.max(1, 760 / size.width) : 1.45, full ? 0 : 0.1),
    [size?.width, size?.height, full],
  );
  const wet = sky === 'rain' || sky === 'storm' || sky === 'snow';
  const dull = wet || sky === 'grey' || sky === 'fog';
  const time = day ? 'day' : 'night';
  const sharp = `house/${time}.webp`;
  const isSharp = useWarm(full ? [sharp] : []) && full;
  return (
    <div ref={box} className={cx('garden', time, sky, dull && 'dull', full && 'full')}>
      <SkyArt sky={sky} day={day} />
      {garden && (
        <div
          className="yard"
          style={
            { left: garden.left, top: garden.top, width: garden.width, height: garden.height, '--w': `${garden.width}px` } as CSSProperties
          }
        >
          <img
            src={isSharp ? sharp : `house/${time}-small.webp`}
            decoding="sync"
            alt=""
            draggable={false}
            onClick={onLawn && ((e) => onLawn(e.clientX - e.currentTarget.getBoundingClientRect().left))}
          />
          {pet && <span className="plate one">{pet.name}</span>}
          {pet && (full || pet.home) && (
            <div className="den">
              <Living
                pet={pet}
                world={garden.world}
                light={day ? (dull ? DULL : undefined) : NIGHT}
                indoors={wet || !day}
                quiet={!full}
                mind={mind}
              />
            </div>
          )}
          {children}
        </div>
      )}
      {wet && <span className={cx('falling', sky === 'snow' ? 'snow' : 'rain')} />}
      {sky === 'fog' && <span className="mist" />}
      {sky === 'storm' && <span className="bolt" />}
    </div>
  );
}

function SkyArt({ sky, day }: { sky: Outside['sky']; day: boolean }) {
  const open = sky === 'clear' || sky === 'cloudy';
  return (
    <span className="heaven" aria-hidden="true">
      {open && !day && <i className="stars" />}
      {open && <i className={day ? 'sun' : 'moon'} />}
      {sky !== 'clear' && sky !== 'fog' && (
        <>
          <i className="cloud cl1" />
          <i className="cloud cl2" />
          <i className="cloud cl3" />
        </>
      )}
    </span>
  );
}
