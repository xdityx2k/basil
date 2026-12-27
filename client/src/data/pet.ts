// Your pet. It lives on the work you finish: each thing you report as done is a meal, and a bigger thing is a bigger one.
// It gets hungry by itself and slowly thinner. Nothing about it is ever shown to anyone else.
import type { Meal, Pet, PetKind, Size, Task, Ticket } from '../../../shared/model.ts';
import { fed, later } from '../../../shared/pet.ts';
import { get, put, useBasil } from './store.ts';
import { now } from './time.ts';

export const bodyNow = (p: Pet, at = Date.now()) => later(p, Date.parse(p.at), at);

/* The pet itself */
const mine = () => get().prefs.find((p) => p.id === 'pet')?.pet;
export const usePet = () => useBasil((s) => s.prefs.find((p) => p.id === 'pet')?.pet);
const save = (pet: Pet) => put('prefs', { id: 'pet', pet });

export function adopt(kind: PetKind, name: string) {
  const old = mine();
  save(old ? { ...old, kind, name } : { kind, name, full: 58, weight: 46, at: now(), born: now(), meals: [] });
}
/** Calls it into its house, or lets it out over the whole screen. */
export function sendHome(home: boolean) {
  const pet = mine();
  if (pet) save({ ...pet, home });
}
const KEPT = 40;
export function giveMeal(meal: Omit<Meal, 'at'>) {
  const pet = mine();
  if (!pet) return;
  const at = now();
  save({ ...pet, ...fed(bodyNow(pet), meal.size), at, meals: [{ ...meal, at }, ...pet.meals].slice(0, KEPT) });
}

const WEEK = 7 * 86_400_000;
/* What it can eat: work you finished and haven't fed it yet */
export interface Dish {
  id: string;
  what: string;
  size: Size;
}
const sizeOfTicket = (t: Ticket): Size => t.size ?? 2;
const doneAt = (t: Ticket) => t.log?.findLast((x) => x.s === 'done')?.at ?? '';

export function useDishes(isMe: (who: string) => boolean): Dish[] {
  const pet = usePet();
  const tickets = useBasil((s) => s.tickets);
  const tasks = useBasil((s) => s.tasks);
  if (!pet) return [];
  const eaten = new Set(pet.meals.map((m) => m.id));
  // Only work from the pet's own time, so an old backlog isn't a feast.
  const week = Date.parse(pet.born) - WEEK;
  const dishes: Dish[] = [
    ...tickets
      .filter((t) => t.stage === 'done' && isMe(t.who) && Date.parse(doneAt(t)) > week)
      .map((t) => ({ id: t.id, what: t.title, size: sizeOfTicket(t) })),
    ...tasks.filter((t: Task) => t.done).map((t) => ({ id: t.id, what: t.text, size: t.size ?? (1 as Size) })),
  ];
  return dishes.filter((d) => !eaten.has(d.id));
}

/* Whether it is out. It is one of the things you can take off your home screen. */
const homeShut = () => get().prefs.find((p) => p.id === 'home')?.shut ?? [];
export const usePetShown = () => useBasil((s) => !s.prefs.find((p) => p.id === 'home')?.shut?.includes('pet'));
export const hidePet = (hidden: boolean) =>
  put('prefs', { id: 'home', shut: [...homeShut().filter((id) => id !== 'pet'), ...(hidden ? ['pet'] : [])] });
