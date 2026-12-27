// One revision up close: the design with its feedback pinned on it, and a way back to every earlier one.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { figmaRef, type Round, type Ticket } from '../../../shared/model.ts';
import { fullPicture, safeLink, uploadDesign, warmDesign } from '../data/pictures.ts';
import { friendly, patch, useBasil, useLevel } from '../data/store.ts';
import type { Chapter } from '../data/talk.ts';
import { addFeedback, captureFigma, useRounds } from '../data/work.ts';
import { go, toast } from '../nav.ts';
import { here } from '../where.ts';
import { Bar, cx, plural } from '../parts/basics.tsx';
import { Design, isPhone } from '../parts/Design.tsx';
import { FileInput } from '../parts/FileInput.tsx';
import { Film } from '../parts/Film.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Menu, MenuItem } from '../parts/overlay.tsx';
import { Editable } from '../parts/text.tsx';
import { Outcome } from '../thread/Outcome.tsx';
import { pinsOf, Say, Talk, useChapters } from '../thread/TicketThread.tsx';
import { NextRound } from './NextRound.tsx';

export function Review({ ticket: t, at }: { ticket: Ticket; at: number }) {
  const rounds = useRounds(t.id);
  const chapters = useChapters(t.id);
  const mayReview = useLevel('reviews') === 2;
  const i = Math.min(Math.max(0, at), rounds.length - 1);
  const [comparing, setComparing] = useState(false);
  const [adding, setAdding] = useState(false);
  // The rounds on either side are one key away.
  useEffect(() => {
    warmDesign(rounds[i + 1]);
    warmDesign(rounds[i - 1]);
  }, [rounds, i]);
  const open = (n: number) => rounds[n] && go(`${t.id}~${n + 1}`);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        here().split('~')[0] !== t.id ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === 'ArrowLeft') open(i - 1);
      if (e.key === 'ArrowRight') open(i + 1);
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  });
  return (
    <>
      <RoundView
        key={rounds[i]!.id}
        ticket={t}
        chapter={chapters.find((c) => c.round === rounds[i])!}
        before={rounds[i - 1]}
        n={i + 1}
        of={rounds.length}
        comparing={comparing}
        onCompare={() => setComparing(!comparing)}
        onShare={() => setAdding(true)}
        film={
          <Film
            ticket={t}
            rounds={rounds}
            at={i}
            onOpen={(r) => open(rounds.indexOf(r))}
            onAdd={mayReview ? () => setAdding(true) : undefined}
          />
        }
      />
      {adding && <NextRound ticket={t} onClose={() => setAdding(false)} />}
    </>
  );
}

interface RoundViewProps {
  ticket: Ticket;
  chapter: Chapter;
  before?: Round;
  n: number;
  of: number;
  comparing: boolean;
  onCompare: () => void;
  onShare: () => void;
  film: ReactNode;
}
function RoundView({ ticket: t, chapter, before, n, of, comparing, onCompare, onShare, film }: RoundViewProps) {
  const r = chapter.round!;
  const mayReview = useLevel('reviews') === 2;
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const compare = comparing && before;
  useEffect(() => {
    if (chosen) panel.current?.querySelector(`[data-id="${CSS.escape(chosen)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [chosen]);

  const working = async (job: () => Promise<string>) => {
    setBusy(true);
    toast(await job().catch((e) => friendly(e, 'That didn’t work. Try again.')));
    setBusy(false);
  };
  const usePictureFile = (picture: File) =>
    working(async () => {
      patch('rounds', r.id, { ...(await uploadDesign(picture)), w: null, h: null });
      return 'Picture added';
    });
  const readFigma = (picture: boolean) =>
    working(async () => {
      const added = await captureFigma(r, { picture });
      return added ? `${plural(added, 'new comment')} from Figma` : picture ? 'Picture updated' : 'No new comments in Figma';
    });

  return (
    <>
      <Bar title={t.title} sub={`Revision ${n} of ${of}`} onBack={() => go(t.id)}>
        {before && (
          <button type="button" className={cx('chip ico', comparing && 'on')} aria-pressed={comparing} onClick={onCompare}>
            <Symbol name="compare" size={16} />
            Compare
          </button>
        )}
        <FigmaMenu round={r} busy={busy} onRead={readFigma} onPicture={() => file.current!.click()} />
      </Bar>
      <FileInput ref={file} onPick={usePictureFile} />
      <div className="rev">
        <div className="canvas">
          <div className={cx('table', compare && 'cmp')}>
            {busy && (
              <p className="reading" role="status">
                Working on it
              </p>
            )}
            {compare ? (
              <>
                <Side title={`Revision ${n - 1}`} round={before} phone={t.phone} />
                <Side title={`Revision ${n}`} round={r} phone={t.phone} />
              </>
            ) : fullPicture(r) ? (
              <Design
                round={r}
                phone={t.phone}
                pins={pinsOf(chapter.posts)}
                chosen={chosen}
                onChoose={setChosen}
                onAdd={mayReview ? (text, spot) => setChosen(addFeedback(r, text, spot).id) : undefined}
              />
            ) : (
              <div className="none">
                <p>This revision has no picture yet.</p>
                <button type="button" className="btn" onClick={() => file.current!.click()}>
                  Add a picture
                </button>
              </div>
            )}
          </div>
          {film}
        </div>
        <aside className="talk" aria-label="Conversation">
          <div className="talk-in" ref={panel}>
            <Editable className="p-title" label="Revision title" value={r.title} onSave={(title) => patch('rounds', r.id, { title })} />
            <Talk ticket={t} chapter={chapter} picked={chosen} onPick={setChosen} />
          </div>
          {n === of && <Outcome ticket={t} round={r} n={n} onShare={onShare} />}
          <Say ticket={t} round={r} n={n} />
        </aside>
      </div>
    </>
  );
}

/* The top strip */
function FigmaMenu({
  round: r,
  busy,
  onRead,
  onPicture,
}: {
  round: Round;
  busy: boolean;
  onRead: (picture: boolean) => void;
  onPicture: () => void;
}) {
  const canRead = useBasil((s) => !!s.backend.figma) && !!figmaRef(r.figma);
  const [link, setLink] = useState(r.figma ?? '');
  const then = (close: () => void, f: () => void) => () => {
    close();
    f();
  };
  return (
    <Menu
      className="chip ico"
      label="Figma"
      end
      button={
        <>
          <Symbol name="link" size={16} />
          Figma
        </>
      }
    >
      {(close) => (
        <div className="fig">
          <label className="lab">
            Frame link
            <input
              className="inp"
              type="url"
              placeholder="Paste a link to the frame"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onBlur={() => link.trim() !== (r.figma ?? '') && patch('rounds', r.id, { figma: link.trim() })}
            />
          </label>
          <ul>
            {canRead && (
              <>
                <MenuItem disabled={busy} onClick={then(close, () => onRead(false))}>
                  <Symbol name="chat" size={16} />
                  Get new comments
                </MenuItem>
                <MenuItem disabled={busy} onClick={then(close, () => onRead(true))}>
                  <Symbol name="refresh" size={16} />
                  Update the picture too
                </MenuItem>
              </>
            )}
            {safeLink(r.figma) && (
              <li>
                <a className="mi" href={r.figma} target="_blank" rel="noopener noreferrer">
                  <Symbol name="out" size={16} />
                  Open in Figma
                </a>
              </li>
            )}
            <MenuItem onClick={then(close, onPicture)}>
              <Symbol name="picture" size={16} />
              Use another picture
            </MenuItem>
          </ul>
        </div>
      )}
    </Menu>
  );
}

const Side = ({ title, round, phone }: { title: string; round: Round; phone?: boolean }) => (
  <figure>
    <figcaption>{title}</figcaption>
    {fullPicture(round) ? (
      <img className={cx(isPhone(round, phone) && 'ph')} src={fullPicture(round)} alt={round.title} decoding="sync" draggable={false} />
    ) : (
      <div className="none">No picture</div>
    )}
  </figure>
);
