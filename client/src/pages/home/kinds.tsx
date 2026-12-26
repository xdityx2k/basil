// Every widget there is: what it shows, the app it belongs to, and the sizes it comes in.
import { useMemo, type ComponentType } from 'react';
import type { Widget } from '../../../../shared/model.ts';
import { useMayOpen } from '../../parts/tiles.tsx';
import { MusicWidget } from './widgets/Music.tsx';
import { PetWidget } from './widgets/Pet.tsx';
import { TossWidget } from './widgets/Toss.tsx';
import { WeatherWidget } from './widgets/Weather.tsx';
import {
  BoardWidget,
  DateWidget,
  InboxWidget,
  MineWidget,
  ProjectsWidget,
  ReviewWidget,
  SprintWidget,
  TasksWidget,
} from './widgets/Work.tsx';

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

const KINDS: Record<string, Kind> = {
  pet: { name: 'Pet', about: 'Lives on the work you finish', icon: 'pet', sizes: ['l'], Body: PetWidget },
  toss: { name: 'Paper toss', about: 'Flick it into the bin', icon: 'toss', sizes: ['l'], Body: TossWidget },
  music: { name: 'Music', about: 'Spotify, and sounds to focus', icon: 'music', sizes: ['l', 'm'], Body: MusicWidget },
  weather: { name: 'Weather', about: 'Right now, where you are', icon: 'weather', sizes: ['s', 'm'], Body: WeatherWidget },
  date: { name: 'Date', about: 'Today, and what is needed by then', icon: 'today', sizes: ['s'], Body: DateWidget },
  tasks: { name: 'My tasks', about: 'Your private list', icon: 'today', sizes: ['l', 'm'], app: 'today', Body: TasksWidget },
  mine: { name: 'You’re working on', about: 'Tickets you picked up', icon: 'tickets', sizes: ['m', 'l'], app: 'tickets', Body: MineWidget },
  review: {
    name: 'In review',
    about: 'Designs waiting for feedback',
    icon: 'tickets',
    sizes: ['m', 'l'],
    app: 'tickets',
    Body: ReviewWidget,
  },
  sprint: { name: 'Sprint', about: 'How far along it is', icon: 'overview', sizes: ['m', 's'], app: 'tickets', Body: SprintWidget },
  projects: { name: 'Projects', about: 'How each one is going', icon: 'overview', sizes: ['m', 'l'], app: 'tickets', Body: ProjectsWidget },
  inbox: { name: 'Inbox', about: 'New messages, and who they are from', icon: 'inbox', sizes: ['s', 'm'], app: 'inbox', Body: InboxWidget },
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
