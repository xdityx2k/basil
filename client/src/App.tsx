import { Activity, memo, startTransition, useEffect, useState, type ReactNode } from 'react';
import { useLook, useTheme } from './data/look.ts';
import { useBasil } from './data/store.ts';
import { useRounds, useTicket } from './data/work.ts';
import { closeOverlay, compose, go, search, useRoute, useUi, type Draft } from './nav.ts';
import { cx, Loading } from './parts/basics.tsx';
import { Compose } from './parts/Compose.tsx';
import { Dock } from './parts/Dock.tsx';
import { Toast } from './parts/overlay.tsx';
import { PhoneBar } from './parts/PhoneBar.tsx';
import { Search } from './parts/Search.tsx';
import { Sidebar } from './parts/Sidebar.tsx';
import { useMayOpen } from './parts/tiles.tsx';
import { Auth } from './pages/Auth.tsx';
import { Board } from './pages/board/Board.tsx';
import { Inbox } from './pages/Inbox.tsx';
import { Review } from './pages/Review.tsx';
import { Reviews } from './pages/Reviews.tsx';
import { Settings } from './pages/Settings.tsx';
import { Team } from './pages/Team.tsx';
import { TicketPage } from './pages/Ticket.tsx';
import { Tickets } from './pages/Tickets.tsx';
import { Today } from './pages/Today.tsx';

/** Older addresses still open the right screen. */
const MOVED: Record<string, string> = { tasks: 'today', decisions: 'reviews' };

export function App() {
  const ready = useBasil((s) => s.ready);
  const auth = useBasil((s) => s.auth);
  const warning = useBasil((s) => s.warning);
  const { page, round } = useRoute();
  const ticket = useTicket(page);
  const rounds = useRounds(page);
  const { layout } = useLook();
  useTheme();
  useShortcuts(ready && !auth);
  if (auth) return <Auth first={auth.first} />;

  const reviewing = !!ticket && !!round && rounds.length > 0;
  const tile = reviewing ? 'reviews' : ticket ? 'tickets' : (MOVED[page] ?? page);
  return (
    <div className={cx('desk', layout === 'sidebar' && 'sidebar-on', tile === 'notes' && 'on-wall')}>
      {layout === 'sidebar' && <Sidebar on={tile} page={page} />}
      <main className={cx('win', reviewing && 'full')}>
        {warning && (
          <p className="warn" role="status">
            {warning}
          </p>
        )}
        {ready ? <Pages /> : <Loading />}
      </main>
      {layout === 'dock' && <Dock on={tile} />}
      <PhoneBar on={tile} />
      {ready && <Overlays />}
    </div>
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
const Kept = ({ on, children }: { on: boolean; children: ReactNode }) => <Activity mode={on ? 'visible' : 'hidden'}>{children}</Activity>;

const TodayPage = memo(Today);
const InboxPage = memo(Inbox);
const TicketsPage = memo(Tickets);
const ReviewsPage = memo(Reviews);
const TeamPage = memo(Team);
const BoardPage = memo(Board);
const SettingsPage = memo(Settings);

/** The main screens stay built while they are out of sight, so switching between them only has to show one and hide another.
    React keeps the hidden ones up to date when it has nothing better to do. */
function Pages() {
  const { page, rest, round } = useRoute();
  const ticket = useTicket(page);
  const rounds = useRounds(page);
  const spare = useSpareTime();
  const mayOpen = useMayOpen();

  const main = ticket ? '' : (MOVED[page] ?? page);
  const inside = (id: string) => (main === id ? rest : '');
  const hour = new Date().setMinutes(0, 0, 0);
  const screens: Record<string, ReactNode> = {
    today: <TodayPage hour={hour} />,
    inbox: <InboxPage id={inside('inbox')} />,
    tickets: <TicketsPage />,
    reviews: <ReviewsPage tab={page === 'decisions' ? 'decisions' : 'reviews'} />,
    team: <TeamPage hour={hour} />,
    notes: <BoardPage note={inside('notes')} />,
    settings: <SettingsPage tab={inside('settings')} />,
  };
  const known = main in screens && mayOpen(main);
  return (
    <>
      {Object.entries(screens).map(
        ([id, screen]) =>
          (spare || id === main) &&
          mayOpen(id) && (
            <Kept key={id} on={id === main}>
              {screen}
            </Kept>
          ),
      )}
      {ticket &&
        (round && rounds.length ? (
          <Review key={`review-${ticket.id}`} ticket={ticket} at={round - 1} />
        ) : (
          <TicketPage key={ticket.id} ticket={ticket} />
        ))}
      {!ticket && !known && (
        <div className="load">
          <p>That isn’t here, or you don’t have access to it.</p>
          <button type="button" className="btn" onClick={() => go('today')}>
            Go to Today
          </button>
        </div>
      )}
    </>
  );
}

const EMPTY: Draft = {};
/** New and Search are built in advance too. They open on the next frame, with nothing left to load. */
function Overlays() {
  const { draft, searching, fresh } = useUi();
  const spare = useSpareTime();
  return (
    <>
      {(spare || draft) && (
        <Kept on={!!draft}>
          <Compose key={fresh} draft={draft ?? EMPTY} />
        </Kept>
      )}
      {(spare || searching) && (
        <Kept on={searching}>
          <Search key={fresh} />
        </Kept>
      )}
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
