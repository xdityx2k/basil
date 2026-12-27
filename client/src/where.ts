// Where you are. One app is in the window at a time, and each remembers what you last looked at in it.
// The address follows: #inbox, #notes/n1, #dsn-24 for a ticket, #dsn-24~3 for its third revision.
import { createContext, startTransition, useContext } from 'react';
import { create } from 'zustand';

/** Screens that had an address of their own in an earlier version. */
const MOVED: Record<string, string> = {
  today: 'inbox',
  tasks: 'inbox',
  reviews: 'tickets',
  team: 'projects/team',
  decisions: 'projects/decisions',
};
const APPS = ['home', 'inbox', 'tickets', 'projects', 'notes', 'settings'];
const pageOf = (route: string) => route.split(/[/~]/)[0]!;
const isTicket = (route: string) => !APPS.includes(pageOf(route));
const appOf = (route: string) => (isTicket(route) ? 'tickets' : pageOf(route));

interface Where {
  route: string;
  /** What each app shows. An app in here is built, and stays built. */
  places: Record<string, string>;
  /** The list or project a ticket was opened from. */
  from: string;
  /** The ticket you will probably open, whose page is already built out of sight. */
  next: string;
}
const inAddress = () => decodeURIComponent(location.hash.slice(1)) || 'home';
function moved({ route: before, places, from }: Where, to: string) {
  const route = MOVED[to] ?? to;
  return {
    route,
    places: { ...places, [appOf(route)]: route },
    from: isTicket(route) && !isTicket(before) && before !== 'home' ? before : from,
  };
}
export const useWhere = create<Where>()(() => ({
  ...moved({ route: '', places: { home: 'home' }, from: 'tickets', next: '' }, inAddress()),
  next: '',
}));

export const go = (route: string) => useWhere.setState((s) => (s.route === route ? s : moved(s, route)));
export const here = () => useWhere.getState().route;
/** Leaves a ticket for wherever it was opened from. */
export const goBack = () => go(useWhere.getState().from);
/** What an app's icon does: opens it as you left it. Pressed again, it goes to the app's first screen. */
export function openApp(app: string) {
  const { route, places } = useWhere.getState();
  go(appOf(route) === app ? app : (places[app] ?? app));
}
/** Builds an app out of sight, for when it is about to be opened. */
export const prepare = (app: string) =>
  startTransition(() => useWhere.setState((s) => (s.places[app] ? s : { places: { ...s.places, [app]: app } })));

/** For whatever opens a ticket: a pointer that rests on it gets its page ready, so the click only has to show it. */
let resting: number | undefined;
export const nearly = (next: string) => ({
  onPointerEnter() {
    clearTimeout(resting);
    resting = window.setTimeout(() => {
      prepare('tickets');
      startTransition(() => useWhere.setState({ next }));
    }, 60);
  },
  onPointerLeave: () => clearTimeout(resting),
});

// The screen changes first and the address follows a moment later, because changing the address makes the browser wait.
let pending: number | undefined;
let written = '';
useWhere.subscribe((now, before) => {
  if (now.route === before.route) return;
  clearTimeout(pending);
  pending = window.setTimeout(() => {
    pending = undefined;
    const route = here();
    if (inAddress() !== route) location.hash = written = route;
  }, 250);
});
addEventListener('hashchange', () => {
  const to = inAddress();
  // News of an address written here can arrive after you have already moved on.
  if (pending === undefined || to !== written) go(to);
});

// What comes in with a screen is simply there with it. Only what arrives later may move.
const SETTLED = 400;
let settling: number | undefined;
export function settle() {
  const { classList } = document.documentElement;
  classList.add('arriving');
  clearTimeout(settling);
  settling = window.setTimeout(() => classList.remove('arriving'), SETTLED);
}
useWhere.subscribe((now, before) => now.route !== before.route && settle());

export const useOpenApp = () => useWhere((s) => appOf(s.route));
/** The app a component is in. */
export const InApp = createContext('');
/** What the app around a component shows. Outside every app: what is on screen. */
export function useRoute() {
  const app = useContext(InApp);
  const route = useWhere((s) => (app ? (s.places[app] ?? app) : s.route));
  const [head = '', rest = ''] = route.split('/');
  const [page = '', round] = head.split('~');
  return { page, rest, round: round ? Number(round) : null };
}
