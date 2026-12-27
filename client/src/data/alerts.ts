// What Basil tells you about while it is open. Everything, until you mute it.
import { get, put, useBasil } from './store.ts';

export const ALERTS = [
  { id: 'letters', name: 'Messages', about: 'Someone writes to you, or sends you a ticket.' },
  { id: 'talk', name: 'Your tickets', about: 'Someone comments on a ticket you have, or asks for a change.' },
] as const;
export type AlertId = (typeof ALERTS)[number]['id'];

const NONE: string[] = [];
export const mutedNow = () => get().prefs.find((p) => p.id === 'alerts')?.shut ?? NONE;
export const useMuted = () => useBasil((s) => s.prefs.find((p) => p.id === 'alerts')?.shut ?? NONE);
export const mute = (id: AlertId, on: boolean) =>
  put('prefs', { id: 'alerts', shut: [...mutedNow().filter((x) => x !== id), ...(on ? [id] : [])] });
