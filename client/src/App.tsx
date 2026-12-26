import { Activity, memo, startTransition, useEffect, useState } from 'react';
import { useBasil } from './data/store.ts';
import { useRounds, useTicket } from './data/work.ts';
import { compose, go, search, useRoute, useUi } from './nav.ts';
import { cx, Loading } from './parts/basics.tsx';
import { Compose } from './parts/Compose.tsx';
import { Dock, PhoneBar } from './parts/Dock.tsx';
import { Toast } from './parts/overlay.tsx';
import { Search } from './parts/Search.tsx';
import { Auth } from './pages/Auth.tsx';
import { Inbox } from './pages/Inbox.tsx';
import { Notes } from './pages/Notes.tsx';
import { Review } from './pages/Review.tsx';
import { Reviews } from './pages/Reviews.tsx';
import { Settings } from './pages/Settings.tsx';
import { TicketPage } from './pages/Ticket.tsx';
import { Tickets } from './pages/Tickets.tsx';
import { Today } from './pages/Today.tsx';

export function App() {
  const ready = useBasil((s) => s.ready);
  const auth = useBasil((s) => s.auth);
  const warning = useBasil((s) => s.warning);
  const { page, round } = useRoute();
  const ticket = useTicket(page);
  const rounds = useRounds(page);
  useShortcuts(ready && !auth);
  if (auth) return <Auth first={auth.first} />;

  const reviewing = !!ticket && !!round && rounds.length > 0;
  const tile = reviewing || page === 'decisions' ? 'reviews' : ticket ? 'tickets' : page === 'tasks' ? 'today' : page;
  return (
    <div className="desk">
      <main className={cx('win', reviewing && 'full')}>
        {warning && (
          <p className="warn" role="status">
            {warning}
          </p>
        )}
        {ready ? <Pages /> : <Loading />}
      </main>
      <Dock on={tile} />
      <PhoneBar on={tile} />
      <Overlays />
    </div>
  );
}

const TodayPage = memo(Today);
const InboxPage = memo(Inbox);
const TicketsPage = memo(Tickets);
const ReviewsPage = memo(Reviews);
const NotesPage = memo(Notes);
const SettingsPage = memo(Settings);

/** The six main screens stay built while they are out of sight, so switching between them only has to show one and hide another.
    React keeps the hidden ones up to date when it has nothing better to do. */
function Pages() {
  const { page, rest, round } = useRoute();
  const ticket = useTicket(page);
  const rounds = useRounds(page);
  const [all, setAll] = useState(false);
  useEffect(() => {
    // The screen you asked for comes first.
    const t = setTimeout(() => startTransition(() => setAll(true)), 150);
    return () => clearTimeout(t);
  }, []);

  const main = ticket ? '' : page === 'tasks' ? 'today' : page === 'decisions' ? 'reviews' : page;
  const inside = (id: string) => (main === id ? rest : '');
  const screens = {
    today: <TodayPage hour={new Date().setMinutes(0, 0, 0)} />,
    inbox: <InboxPage id={inside('inbox')} />,
    tickets: <TicketsPage />,
    reviews: <ReviewsPage tab={page === 'decisions' ? 'decisions' : 'reviews'} />,
    notes: <NotesPage id={inside('notes')} />,
    settings: <SettingsPage tab={inside('settings')} />,
  };
  return (
    <>
      {Object.entries(screens).map(
        ([id, screen]) =>
          (all || id === main) && (
            <Activity key={id} mode={id === main ? 'visible' : 'hidden'}>
              {screen}
            </Activity>
          ),
      )}
      {ticket &&
        (round && rounds.length ? (
          <Review key={`review-${ticket.id}`} ticket={ticket} at={round - 1} />
        ) : (
          <TicketPage key={ticket.id} ticket={ticket} />
        ))}
      {!ticket && !(main in screens) && (
        <div className="load">
          <p>That ticket is gone.</p>
          <button type="button" className="btn" onClick={() => go('tickets')}>
            See all tickets
          </button>
        </div>
      )}
    </>
  );
}

function Overlays() {
  const draft = useUi((s) => s.draft);
  const searching = useUi((s) => s.searching);
  return (
    <>
      {draft && <Compose draft={draft} />}
      {searching && <Search />}
      <Toast />
    </>
  );
}

function useShortcuts(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const { draft, searching } = useUi.getState();
      if (draft || searching || document.querySelector('.veil')) return;
      const command = e.metaKey || e.ctrlKey;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if (command && e.key.toLowerCase() === 'k') search();
      else if (!command && !e.altKey && !typing && e.key === 'c') compose();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, [on]);
}
