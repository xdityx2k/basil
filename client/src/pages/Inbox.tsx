// The inbox: people, WhatsApp, Figma, Tomato and agents, in one list that you read, answer and clear.
import { useEffect, useState, type KeyboardEvent } from 'react';
import type { Who } from '../../../shared/model.ts';
import { read, useThreads, type Thread } from '../data/inbox.ts';
import { useWindowed } from '../data/look.ts';
import { usePerson } from '../data/people.ts';
import { useBasil, useLevel } from '../data/store.ts';
import { stamp } from '../data/time.ts';
import { go, press, useRoute, write } from '../nav.ts';
import { Avatar, cx, IconButton } from '../parts/basics.tsx';
import { Icon, Symbol, type SymbolName } from '../parts/icons.tsx';
import { Menu, MenuItem } from '../parts/overlay.tsx';
import { useFront } from '../windows.ts';
import { Conversation } from './inbox/Conversation.tsx';
import { Outside } from './inbox/Outside.tsx';
import { PasteChat } from './inbox/PasteChat.tsx';
import { putAway } from './inbox/ThreadBar.tsx';

const ICONS: Record<string, string> = { WhatsApp: 'whatsapp', Figma: 'figma', Tomato: 'tomato', Agent: 'agents' };

interface Folder {
  id: string;
  name: string;
  symbol: SymbolName;
  holds: (t: Thread, me: Who) => boolean;
  empty: string;
}
const FOLDERS: Folder[] = [
  { id: 'inbox', name: 'Inbox', symbol: 'inbox', holds: (t) => !t.archived, empty: 'You’re all caught up.' },
  { id: 'starred', name: 'Starred', symbol: 'star', holds: (t) => t.star, empty: 'Star something to find it here.' },
  {
    id: 'sent',
    name: 'Sent',
    symbol: 'send',
    holds: (t, me) => t.letters.some((l) => l.who === me),
    empty: 'You haven’t written to anyone yet.',
  },
  { id: 'archive', name: 'Archive', symbol: 'archive', holds: (t) => t.archived, empty: 'Nothing is archived yet.' },
];
/** Places in the inbox: a folder, everything from one service, or everything with one person. */
type Place = { folder: Folder } | { src: string } | { who: Who };
const INBOX: Place = { folder: FOLDERS[0]! };
const isIn = (t: Thread, place: Place, me: Who) => {
  if ('folder' in place) return place.folder.holds(t, me);
  if ('src' in place) return t.message?.src === place.src && !t.archived;
  return !!t.letters.length && t.people.includes(place.who);
};

export function Inbox() {
  const id = useRoute().rest;
  const threads = useThreads();
  const me = useBasil((s) => s.me);
  const person = usePerson();
  const windowed = useWindowed();
  const isFront = useFront() === 'inbox';
  const [place, setPlace] = useState(INBOX);
  const [query, setQuery] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [pasting, setPasting] = useState(false);
  const mayPaste = useLevel('inbox') === 2;
  const opened = threads.find((t) => t.id === id);
  useEffect(() => {
    if (opened && isFront) read(opened);
  }, [opened, isFront]);

  const q = query.trim().toLowerCase();
  const has = (t: Thread) =>
    [t.subject, t.message?.text, ...t.letters.map((l) => l.text), ...t.people.map((p) => person(p).name)]
      .join(' ')
      .toLowerCase()
      .includes(q);
  // Searching looks everywhere, the archive too. What you are reading stays in the list after it is no longer unread.
  const listed = threads.filter((t) => (q ? has(t) : isIn(t, place, me)) && (!onlyUnread || t.unread || t === opened));
  const name = 'folder' in place ? place.folder.name : 'src' in place ? place.src : person(place.who).name;
  const pick = (next: Place) => {
    setPlace(next);
    setQuery('');
    go('inbox');
  };
  const places = <Places threads={threads} place={place} onPick={pick} />;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const at = listed.findIndex((t) => t === opened);
    if (step) {
      e.preventDefault();
      const next = listed[Math.min(listed.length - 1, Math.max(0, at + step))];
      if (next) go(`inbox/${next.id}`);
    } else if (e.key === 'e' && opened && !opened.message?.made) {
      putAway(opened);
      const next = listed[at + 1] ?? listed[at - 1];
      go(next ? `inbox/${next.id}` : 'inbox');
    }
  };
  return (
    <div className={cx('split mail', windowed && 'has-side', opened && 'open')} onKeyDown={onKeyDown}>
      {windowed && (
        <nav className="side source" aria-label="Inbox folders">
          <header className="bar" />
          <div className="scr">{places}</div>
        </nav>
      )}
      <section className="side threads" aria-label={name}>
        <header className="bar">
          {windowed ? (
            <h1>{name}</h1>
          ) : (
            <Menu className="title-menu" button={<h1>{name}</h1>}>
              {() => places}
            </Menu>
          )}
          <span className="grow" />
          <IconButton
            icon="filter"
            label={onlyUnread ? 'Show everything' : 'Show only unread'}
            aria-pressed={onlyUnread}
            className={cx(onlyUnread && 'lit')}
            onClick={() => setOnlyUnread(!onlyUnread)}
          />
          {mayPaste && <IconButton icon="chat" label="Paste from WhatsApp" onClick={() => setPasting(true)} />}
          <IconButton icon="edit" label="New message" onClick={() => write('who' in place ? { to: [place.who] } : {})} />
        </header>
        <label className="find">
          <Symbol name="search" size={16} />
          <input
            type="search"
            aria-label="Search the inbox"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <ul className="scr">
          {listed.map((t) => (
            <Row key={t.id} thread={t} on={t === opened} />
          ))}
          {!listed.length && (
            <li className="empty pad">
              {q ? 'Nothing found.' : onlyUnread ? 'Nothing unread.' : 'folder' in place ? place.folder.empty : 'Nothing here yet.'}
            </li>
          )}
        </ul>
      </section>
      <div className="pane">
        {opened ? (
          opened.message ? (
            <Outside key={opened.id} thread={opened} />
          ) : (
            <Conversation key={opened.id} thread={opened} />
          )
        ) : (
          <div className="pane mid">
            <Icon name="inbox" size={72} />
            <p className="mut">Pick something to read, or write to someone.</p>
            <button type="button" className="btn pri" onClick={() => write()}>
              New message
            </button>
          </div>
        )}
      </div>
      {pasting && <PasteChat onClose={() => setPasting(false)} />}
    </div>
  );
}

function Places({ threads, place, onPick }: { threads: Thread[]; place: Place; onPick: (p: Place) => void }) {
  const me = useBasil((s) => s.me);
  const person = usePerson();
  const people = useBasil((s) => s.people).filter((p) => !p.off && p.id !== me);
  const sources = Object.keys(ICONS).filter((src) => threads.some((t) => t.message?.src === src));
  const count = (p: Place) => threads.filter((t) => t.unread && isIn(t, p, me)).length || '';
  return (
    <>
      <ul>
        {FOLDERS.map((folder) => (
          <MenuItem key={folder.id} on={'folder' in place && place.folder === folder} onClick={() => onPick({ folder })}>
            <Symbol name={folder.symbol} size={16} />
            {folder.name}
            {folder.id === 'inbox' && <span className="mut when">{count({ folder })}</span>}
          </MenuItem>
        ))}
      </ul>
      {people.length > 0 && <h3>People</h3>}
      <ul>
        {people.map(({ id }) => (
          <MenuItem key={id} on={'who' in place && place.who === id} onClick={() => onPick({ who: id })}>
            <Avatar who={id} size={20} />
            <span className="one">{person(id).name}</span>
            <span className="mut when">{count({ who: id })}</span>
          </MenuItem>
        ))}
      </ul>
      {sources.length > 0 && <h3>From outside</h3>}
      <ul>
        {sources.map((src) => (
          <MenuItem key={src} on={'src' in place && place.src === src} onClick={() => onPick({ src })}>
            <Icon name={ICONS[src]!} size={20} />
            {src === 'Agent' ? 'Agents' : src}
            <span className="mut when">{count({ src })}</span>
          </MenuItem>
        ))}
      </ul>
    </>
  );
}

function Row({ thread: t, on }: { thread: Thread; on: boolean }) {
  const me = useBasil((s) => s.me);
  const person = usePerson();
  const names = t.people.length === 1 ? person(t.people[0]!).name : t.people.map((p) => person(p).first).join(', ');
  const said = t.text || 'Shared something';
  const from = t.who === me ? 'You: ' : t.people.length > 1 ? `${person(t.who).first}: ` : '';
  return (
    <li className={cx('mailrow', t.unread && 'unread')}>
      <button type="button" className={cx('msg', on && 'on')} aria-current={on} {...press(() => go(`inbox/${t.id}`))}>
        <span className="from">
          <Avatar who={t.people.find((p) => p === t.who) ?? t.people[0]!} size={34} />
          {t.message ? (
            <Icon name={ICONS[t.message.src] ?? 'inbox'} size={18} />
          ) : (
            t.people.length > 1 && <span className="more-n">{t.people.length}</span>
          )}
        </span>
        <span className="grow">
          <span className="row">
            <b className="grow one">{names}</b>
            {t.star && <Symbol name="star" size={13} />}
            <time className="mut nw">{stamp(t.time)}</time>
          </span>
          {t.subject && <span className="one subj">{t.subject}</span>}
          <span className="mut two-l">
            {from}
            {said}
          </span>
        </span>
      </button>
      {!t.message?.made && (
        <IconButton icon="archive" size={16} label={t.archived ? 'Move to inbox' : 'Archive'} className="act" onClick={() => putAway(t)} />
      )}
    </li>
  );
}
