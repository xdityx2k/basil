import { lazy, Suspense } from 'react';
import { cx, IconButton } from '../../parts/basics.tsx';
import { Icon, Symbol } from '../../parts/icons.tsx';
import { Sheet } from '../../parts/overlay.tsx';
import type { Kind, WidgetSize } from './kinds.tsx';

const PetArt = lazy(() => import('./pet/PetArt.tsx').then((m) => ({ default: m.PetArt })));

interface GalleryProps {
  kinds: Partial<Record<string, Kind>>;
  have: string[];
  onAdd: (id: string, size: WidgetSize) => void;
  onClose: () => void;
}
/** Everything that can go on the home screen. */
export const Gallery = ({ kinds, have, onAdd, onClose }: GalleryProps) => (
  <Sheet label="Add a widget" className="gallery" onClose={onClose}>
    <header className="row">
      <h2 className="grow">Add a widget</h2>
      <IconButton icon="x" label="Close" onClick={onClose} />
    </header>
    <ul>
      {Object.entries(kinds).map(([id, kind]) => {
        const has = have.includes(id);
        return (
          <li key={id}>
            <button type="button" className={cx(has && 'has')} aria-disabled={has} onClick={() => has || onAdd(id, kind!.sizes[0]!)}>
              {id === 'pet' ? (
                <Suspense fallback={<span className="pet-pic" />}>
                  <span className="pet-pic">
                    <PetArt kind="fox" />
                  </span>
                </Suspense>
              ) : (
                <Icon name={kind!.icon} size={52} />
              )}
              <span className="grow">
                <b>{kind!.name}</b>
                <span className="mut">{kind!.about}</span>
              </span>
              <Symbol name={has ? 'check' : 'plus'} />
            </button>
          </li>
        );
      })}
    </ul>
  </Sheet>
);
