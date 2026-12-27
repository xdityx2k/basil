import { Activity, lazy, memo, startTransition, Suspense, useEffect, useState, type ComponentType } from 'react';
import { useLook, useTheme } from './data/look.ts';
import { useBasil } from './data/store.ts';
import { closeOverlay, compose, go, search, useUi, type Draft } from './nav.ts';
import { cx, Loading } from './parts/basics.tsx';
import { Compose } from './parts/Compose.tsx';
import { Dock } from './parts/Dock.tsx';
import { useNews } from './parts/news.ts';
import { NewMessage } from './parts/NewMessage.tsx';
import { Toast } from './parts/overlay.tsx';
import { PhoneBar } from './parts/PhoneBar.tsx';
import { Search } from './parts/Search.tsx';
import { Sidebar } from './parts/Sidebar.tsx';
import { TILES, useMayOpen } from './parts/tiles.tsx';
import { useWide } from './parts/wide.ts';
import { Home } from './pages/home/Home.tsx';
import { Missing } from './pages/Missing.tsx';
import { here, InApp, prepare, useOpenApp, useWhere } from './where.ts';

/** The code of each app arrives on its own, so the home screen doesn't wait for all of them. */
const LOAD: Record<string, () => Promise<{ default: ComponentType }>> = {
  inbox: () => import('./pages/Inbox.tsx'),
  tickets: () => import('./pages/Tickets.tsx'),
  projects: () => import('./pages/Projects.tsx'),
  notes: () => import('./pages/board/Board.tsx'),
  settings: () => import('./pages/Settings.tsx'),
};
const arrived: Record<string, ComponentType> = {};
/** Fetches every app, then builds them one at a time, with room in between for whatever you do meanwhile. */
async function fetchAll() {
  await Promise.all(Object.entries(LOAD).map(async ([id, load]) => (arrived[id] = (await load()).default)));
  for (const id of Object.keys(LOAD)) {
    await new Promise((done) => setTimeout(done, 250));
    prepare(id);
  }
}
const screens: Record<string, ComponentType> = {};
/** React waits a third of a second before it shows something lazy, even when the code is there. So what has arrived is used as it is. */
const screenOf = (id: string) => (screens[id] ??= memo(arrived[id] ?? lazy(LOAD[id]!)));
const Auth = lazy(() => import('./pages/Auth.tsx'));

export function App() {
  const ready = useBasil((s) => s.ready);
  const auth = useBasil((s) => s.auth);
  const warning = useBasil((s) => s.warning);
  const open = useOpenApp();
  const { layout, slim } = useLook();
  const wide = useWide();
  const sidebar = wide && layout === 'sidebar';
  useTheme();
  useShortcuts(ready && !auth);
  if (auth)
    return (
      <Suspense>
        <Auth first={auth.first} />
      </Suspense>
    );
  return (
    <div className={cx('desk', sidebar ? 'sidebar-on' : wide && 'dock-on', slim && 'is-slim', open === 'home' && 'at-home')}>
      {sidebar && <Sidebar on={open} />}
      {ready ? (
        <>
          <Home />
          <Apps open={open} />
        </>
      ) : (
        <Loading />
      )}
      {wide && !sidebar && <Dock on={open} />}
      {!wide && <PhoneBar on={open} />}
      {ready && <Overlays />}
      {warning && (
        <p className="warn" role="status">
          {warning}
        </p>
      )}
    </div>
  );
}

/** The apps you have opened stay built and drawn behind the one in front, so going back to one only has to show it. */
function Apps({ open }: { open: string }) {
  const places = useWhere((s) => s.places);
  const mayOpen = useMayOpen();
  return (
    <main className="space" inert={open === 'home'}>
      {TILES.map(({ id, name }) => {
        if (!LOAD[id] || !places[id]) return null;
        const Screen = screenOf(id);
        return (
          <InApp key={id} value={id}>
            <section className={cx('screen', open === id && 'on')} aria-label={name} inert={open !== id}>
              <Suspense>{mayOpen(id) ? <Screen /> : <Missing />}</Suspense>
            </section>
          </InApp>
        );
      })}
    </main>
  );
}

/** True once the first screen has been drawn, when there is time to fetch and build what may be opened next. */
function useSpareTime() {
  const [spare, setSpare] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      void fetchAll();
      startTransition(() => setSpare(true));
    }, 400);
    return () => clearTimeout(t);
  }, []);
  return spare;
}

const EMPTY: Draft = {};
/** New and Search are built in advance. They open on the next frame, with nothing left to load. */
function Overlays() {
  const { draft, searching, outgoing, fresh } = useUi();
  const spare = useSpareTime();
  useNews();
  return (
    <>
      {(spare || draft) && (
        <Activity mode={draft ? 'visible' : 'hidden'}>
          <Compose key={fresh} draft={draft ?? EMPTY} />
        </Activity>
      )}
      {(spare || searching) && (
        <Activity mode={searching ? 'visible' : 'hidden'}>
          <Search key={fresh} />
        </Activity>
      )}
      {outgoing && <NewMessage start={outgoing} />}
      <Toast />
    </>
  );
}

function useShortcuts(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const command = e.metaKey || e.ctrlKey;
      const typing = !!(e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
      const covered = [...document.querySelectorAll('.veil, .menu')].some((x) => x.checkVisibility());
      if (command && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (useUi.getState().searching) closeOverlay();
        else if (!covered) search();
      } else if (!command && !e.altKey && !typing && !covered && e.key === 'c') {
        e.preventDefault();
        compose();
        // A board uses Escape to let go of what is selected.
      } else if (e.key === 'Escape' && !typing && !covered && !here().startsWith('notes/')) {
        // Out of a ticket or project first, then out of the app.
        const back = document.querySelector<HTMLButtonElement>('.screen.on .back');
        if (back?.checkVisibility()) back.click();
        else go('home');
      }
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, [on]);
}
