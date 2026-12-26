import { Activity, memo, startTransition, useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';
import { useLook, useTheme, useWindowed } from './data/look.ts';
import { useBasil } from './data/store.ts';
import { closeOverlay, compose, search, useUi, type Draft } from './nav.ts';
import { cx, Loading } from './parts/basics.tsx';
import { Compose } from './parts/Compose.tsx';
import { Dock } from './parts/Dock.tsx';
import { useNews } from './parts/news.ts';
import { NewMessage } from './parts/NewMessage.tsx';
import { MenuBar } from './parts/MenuBar.tsx';
import { Toast } from './parts/overlay.tsx';
import { PhoneBar } from './parts/PhoneBar.tsx';
import { Search } from './parts/Search.tsx';
import { Sidebar } from './parts/Sidebar.tsx';
import { TILES, useMayOpen } from './parts/tiles.tsx';
import { useWide } from './parts/wide.ts';
import { Window } from './parts/Window.tsx';
import { Auth } from './pages/Auth.tsx';
import { Boards } from './pages/board/Board.tsx';
import { Home } from './pages/home/Home.tsx';
import { Inbox } from './pages/Inbox.tsx';
import { Missing } from './pages/Missing.tsx';
import { Overview } from './pages/Overview.tsx';
import { Settings } from './pages/Settings.tsx';
import { TicketsApp } from './pages/TicketsApp.tsx';
import { Today } from './pages/Today.tsx';
import { useFront, useRoute, useShell } from './windows.ts';

export function App() {
  const ready = useBasil((s) => s.ready);
  const auth = useBasil((s) => s.auth);
  const warning = useBasil((s) => s.warning);
  const { page } = useRoute();
  const front = useFront();
  const { slim } = useLook();
  const windowed = useWindowed();
  const wide = useWide();
  const room = useRoom();
  useTheme();
  useShortcuts(ready && !auth);
  if (auth) return <Auth first={auth.first} />;

  return (
    <div className={cx('desk', windowed ? 'windowed' : wide && 'sidebar-on', slim && 'is-slim', front === 'home' && 'at-home')}>
      {windowed && <MenuBar />}
      {wide && !windowed && <Sidebar on={front} page={page} />}
      {ready ? (
        <>
          <Home windowed={windowed} />
          <Windows room={windowed ? room : ''} />
        </>
      ) : (
        <Loading />
      )}
      {windowed && <Dock on={front} />}
      {!wide && <PhoneBar on={front} />}
      {ready && <Overlays />}
      {warning && (
        <p className="warn" role="status">
          {warning}
        </p>
      )}
    </div>
  );
}

/** The size of the screen, so windows can stay inside it. */
function useRoom() {
  return useSyncExternalStore(
    (f) => {
      addEventListener('resize', f);
      return () => removeEventListener('resize', f);
    },
    () => `${innerWidth} ${innerHeight}`,
  );
}

/** True shortly after the first screen is drawn, when there is time to build what may be opened next. */
function useSpareTime() {
  const [spare, setSpare] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => startTransition(() => setSpare(true)), 150);
    return () => clearTimeout(t);
  }, []);
  return spare;
}

const CONTENT: Record<string, ComponentType> = {
  today: memo(Today),
  inbox: memo(Inbox),
  tickets: memo(TicketsApp),
  team: memo(Overview),
  notes: memo(Boards),
  settings: memo(Settings),
};
/** Every app is built in advance and stays built when you close it, so opening one only has to show it. */
function Windows({ room }: { room: string }) {
  const spare = useSpareTime();
  const mayOpen = useMayOpen();
  const wins = useShell((s) => s.wins);
  return TILES.map(({ id, name }, nth) => {
    const Content = CONTENT[id];
    if (!Content || !(spare || wins[id])) return null;
    return (
      <Window key={id} app={id} name={name} nth={nth - 1} room={room}>
        {mayOpen(id) ? <Content /> : <Missing />}
      </Window>
    );
  });
}

const EMPTY: Draft = {};
/** New and Search are built in advance too. They open on the next frame, with nothing left to load. */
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
      const command = e.metaKey || e.ctrlKey;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      const wantsSearch = command && e.key.toLowerCase() === 'k';
      const wantsNew = !command && !e.altKey && !typing && e.key === 'c';
      if (!wantsSearch && !wantsNew) return;
      e.preventDefault();
      if (wantsSearch && useUi.getState().searching) return closeOverlay();
      const covered = [...document.querySelectorAll('.veil')].some((x) => x.checkVisibility());
      if (!covered) (wantsSearch ? search : compose)();
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, [on]);
}
