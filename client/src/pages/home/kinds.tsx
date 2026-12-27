// Every widget there is: what it shows, the app it belongs to, and the sizes it comes in.
import { lazy, useMemo, type ComponentType } from 'react';
import type { Widget } from '../../../../shared/model.ts';
import { useMayOpen } from '../../parts/tiles.tsx';
import { MusicWidget } from './widgets/Music.tsx';
import { WeatherWidget } from './widgets/Weather.tsx';
import { BoardWidget, DateWidget, ProjectsWidget, ReviewWidget, UpNextWidget } from './widgets/Work.tsx';

export type WidgetSize = Widget['size'];
export interface BodyProps {
  /** The home screen is in sight. Out of sight, nothing should move or load. */
  on: boolean;
  size: WidgetSize;
}
export interface Kind {
  name: string;
  about: string;
  /** Its picture in the gallery. */
  icon: string;
  sizes: WidgetSize[];
  /** The app it belongs to, for people who can't open that one. */
  app?: string;
  Body: ComponentType<BodyProps>;
}
export const SIZE_NAMES: Record<WidgetSize, string> = { s: 'Small', m: 'Wide', l: 'Large' };

/* The two that play arrive after the rest of the home screen is there. */
const PetWidget = lazy(() => import('./widgets/Pet.tsx'));
const TossWidget = lazy(() => import('./widgets/Toss.tsx'));

const KINDS: Record<string, Kind> = {
  tasks: { name: 'Up next', about: 'What is in your inbox', icon: 'inbox', sizes: ['l', 'm'], app: 'inbox', Body: UpNextWidget },
  music: { name: 'Music', about: 'Spotify, and sounds to focus', icon: 'music', sizes: ['m', 'l'], Body: MusicWidget },
  weather: { name: 'Weather', about: 'Right now, where you are', icon: 'weather', sizes: ['s', 'm'], Body: WeatherWidget },
  date: { name: 'Date', about: 'Today, and what is needed by then', icon: 'inbox', sizes: ['s'], Body: DateWidget },
  pet: { name: 'Pet', about: 'Lives on the work you finish', icon: 'pet', sizes: ['l'], Body: PetWidget },
  toss: { name: 'Paper toss', about: 'Flick it into the bin', icon: 'toss', sizes: ['l'], Body: TossWidget },
  review: {
    name: 'In review',
    about: 'Designs that wait for feedback',
    icon: 'tickets',
    sizes: ['l', 'm'],
    app: 'tickets',
    Body: ReviewWidget,
  },
  projects: {
    name: 'Projects',
    about: 'How far along each one is',
    icon: 'projects',
    sizes: ['l', 'm'],
    app: 'projects',
    Body: ProjectsWidget,
  },
  board: { name: 'Board', about: 'The newest post-its', icon: 'notes', sizes: ['s', 'm'], app: 'notes', Body: BoardWidget },
};
/** The widgets this person may have. */
export function useKinds() {
  const mayOpen = useMayOpen();
  const ids = Object.keys(KINDS)
    .filter((id) => mayOpen(KINDS[id]!.app ?? 'home'))
    .join();
  return useMemo<Partial<Record<string, Kind>>>(() => Object.fromEntries(ids.split(',').map((id) => [id, KINDS[id]!])), [ids]);
}
