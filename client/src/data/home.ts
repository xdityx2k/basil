// What is on your home screen. Everything is, until you take it off.
import { get, put, useBasil } from './store.ts';

export const HOME_PARTS = [
  { id: 'house', name: 'Pet’s house and weather', about: 'The garden, with the sky that is over you right now.' },
  { id: 'music', name: 'Record player', about: 'Lo-fi beats, and songs from Spotify.' },
  { id: 'toss', name: 'Paper toss', about: 'For when you need a minute.' },
  { id: 'pet', name: 'Your pet, walking around', about: 'It wanders over every screen until you send it home.' },
] as const;
export type HomePart = (typeof HOME_PARTS)[number]['id'];

const NONE: string[] = [];
const hidden = () => get().prefs.find((p) => p.id === 'home')?.shut ?? NONE;
export const useHidden = () => useBasil((s) => s.prefs.find((p) => p.id === 'home')?.shut ?? NONE);
export const useShown = (part: HomePart) => !useHidden().includes(part);
export const showPart = (part: HomePart, on: boolean) =>
  put('prefs', { id: 'home', shut: [...hidden().filter((id) => id !== part), ...(on ? [] : [part])] });
