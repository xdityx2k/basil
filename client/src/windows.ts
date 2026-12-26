// Every app has a window of its own, with its own place in Basil: a ticket opens inside the Tickets window, whichever window you
// came from. The address follows the window in front: #tickets, #notes/n1, #dsn-24 for a ticket, #dsn-24~3 for its third round.
import { createContext, useContext } from 'react';
import { create } from 'zustand';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Win {
  /** What it shows. */
  route: string;
  /** Fills the whole space above the dock. */
  big: boolean;
}
interface Shell {
  /** The open windows. One that isn't in the stack is minimised. */
  wins: Record<string, Win>;
  /** The windows you can see, the one in front last. */
  stack: string[];
  /** What "show the desktop" put away, so the same button brings it back. */
  away: string[];
  boxes: Record<string, Box>;
}
export const MIN = { w: 780, h: 440 };

/** Screens that live inside another app, or had an address of their own in an earlier version. */
const INSIDE: Record<string, string> = { tasks: 'today', decisions: 'team', reviews: 'tickets', projects: 'tickets' };
const APPS = ['today', 'inbox', 'tickets', 'team', 'notes', 'settings'];
/** Anything else is the number of a ticket. */
const appOf = (route: string) => {
  const page = route.split(/[/~]/)[0]!;
  return INSIDE[page] ?? (APPS.includes(page) ? page : 'tickets');
};

const KEPT_AT = 'basil-windows';
function keptBoxes(): Shell['boxes'] {
  try {
    return JSON.parse(localStorage.getItem(KEPT_AT) ?? '{}');
  } catch {
    return {};
  }
}
const inAddress = () => decodeURIComponent(location.hash.slice(1)) || 'home';
export const useShell = create<Shell>()(() => ({ ...opened({ wins: {}, stack: [], away: [] }, inAddress()), boxes: keptBoxes() }));

function opened({ wins, stack, away }: Omit<Shell, 'boxes'>, route: string): Omit<Shell, 'boxes'> {
  if (route === 'home') return { wins, stack: [], away: stack.length ? stack : away };
  const app = appOf(route);
  return {
    wins: { ...wins, [app]: { big: wins[app]?.big ?? false, route } },
    stack: [...stack.filter((x) => x !== app), app],
    away: [],
  };
}
const frontOf = (s: Shell) => s.stack.at(-1) ?? 'home';
const routeOf = (s: Shell) => s.wins[frontOf(s)]?.route ?? 'home';

/** Shows something in the window it belongs to, and brings that window to the front. */
export const go = (route: string) => useShell.setState((s) => (routeOf(s) === route ? s : opened(s, route)));
/** What a tile does: opens its app, or brings back the window as you left it. */
export const openApp = (app: string) => {
  const { wins, stack, away } = useShell.getState();
  if (app !== 'home') return go(wins[app]?.route ?? app);
  if (stack.length) return go('home');
  useShell.setState({ stack: away.filter((x) => wins[x]), away: [] });
};
export const raise = (app: string) =>
  useShell.setState((s) => (frontOf(s) === app ? s : { stack: [...s.stack.filter((x) => x !== app), app] }));
export const minimise = (app: string) => useShell.setState((s) => ({ stack: s.stack.filter((x) => x !== app) }));
export const close = (app: string) =>
  useShell.setState((s) => {
    const { [app]: _, ...wins } = s.wins;
    return { wins, stack: s.stack.filter((x) => x !== app), away: s.away.filter((x) => x !== app) };
  });
export const zoom = (app: string) =>
  useShell.setState((s) => ({ wins: { ...s.wins, [app]: { ...s.wins[app]!, big: !s.wins[app]!.big } } }));
export function placeWindow(app: string, box: Box) {
  useShell.setState((s) => ({ boxes: { ...s.boxes, [app]: box }, wins: { ...s.wins, [app]: { ...s.wins[app]!, big: false } } }));
  try {
    localStorage.setItem(KEPT_AT, JSON.stringify(useShell.getState().boxes));
  } catch {
    /* Full, or off: the window is simply back where it was next time. */
  }
}

// The screen changes first and the address follows a moment later, because changing the address makes the browser wait.
let pending: number | undefined;
let written = '';
useShell.subscribe((now, before) => {
  if (routeOf(now) === routeOf(before)) return;
  clearTimeout(pending);
  pending = window.setTimeout(() => {
    pending = undefined;
    const route = routeOf(useShell.getState());
    if (inAddress() !== route) location.hash = written = route;
  }, 250);
});
addEventListener('hashchange', () => {
  const to = inAddress();
  // News of an address written here can arrive after you have already moved on.
  if (pending === undefined || to !== written) go(to);
});

export const here = () => routeOf(useShell.getState());
/** The app in front, or 'home' when nothing covers the desktop. */
export const useFront = () => useShell(frontOf);

/** The app a component is in. */
export const InApp = createContext('');
/** What the window around a component shows. Outside every window: what the one in front shows. */
export function useRoute() {
  const app = useContext(InApp);
  const route = useShell((s) => (app ? (s.wins[app]?.route ?? app) : routeOf(s)));
  const [head = '', rest = ''] = route.split('/');
  const [page = '', round] = head.split('~');
  return { page, rest, round: round ? Number(round) : null };
}
