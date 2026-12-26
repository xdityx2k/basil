// One round on the table: the design with its feedback pinned on it, what was decided, and a way back to every earlier round.
import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { figmaRef, type Feedback, type Round, type Ticket } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { fullPicture, safeLink, uploadDesign, warm } from '../data/pictures.ts';
import { drop, friendly, get, patch, put, useBasil } from '../data/store.ts';
import { now, when } from '../data/time.ts';
import { addFeedback, captureFigma, useFeedback, useRounds } from '../data/work.ts';
import { go, press, toast } from '../nav.ts';
import { AddLine, Avatar, Bar, cx, IconButton, Picture, plural } from '../parts/basics.tsx';
import { FileInput } from '../parts/FileInput.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Menu, MenuItem } from '../parts/overlay.tsx';
import { Editable } from '../parts/text.tsx';
import { NextRound } from './NextRound.tsx';

interface Spot {
  x: number;
  y: number;
}

export function Review({ ticket: t, at }: { ticket: Ticket; at: number }) {
  const rounds = useRounds(t.id);
  const i = Math.min(Math.max(0, at), rounds.length - 1);
  const [comparing, setComparing] = useState(false);
  const [adding, setAdding] = useState(false);
  // The rounds on either side are one key away.
  useEffect(() => {
    warm(rounds[i + 1]);
    warm(rounds[i - 1]);
  }, [rounds, i]);
  const open = (n: number) => rounds[n] && go(`${t.id}~${n + 1}`);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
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
        round={rounds[i]!}
        before={rounds[i - 1]}
        n={i + 1}
        of={rounds.length}
        comparing={comparing}
        onCompare={() => setComparing(!comparing)}
        film={<Film ticket={t} rounds={rounds} at={i} onOpen={open} onAdd={() => setAdding(true)} />}
      />
      {adding && <NextRound ticket={t} onClose={() => setAdding(false)} />}
    </>
  );
}

interface RoundViewProps {
  ticket: Ticket;
  round: Round;
  before?: Round;
  n: number;
  of: number;
  comparing: boolean;
  onCompare: () => void;
  film: React.ReactNode;
}
function RoundView({ ticket: t, round: r, before, n, of, comparing, onCompare, film }: RoundViewProps) {
  const feedback = useFeedback(r.id);
  const roots = feedback.filter((f) => !f.re || !feedback.some((x) => x.id === f.re));
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const compare = comparing && before;

  const choose = (id: string) => {
    setChosen(id);
    requestAnimationFrame(() =>
      panel.current?.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    );
  };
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
      <Bar title={t.title} sub={`Round ${n} of ${of}`} onBack={() => go(t.id)}>
        {before && (
          <button type="button" className={cx('chip ico', comparing && 'on')} aria-pressed={comparing} onClick={onCompare}>
            <Symbol name="compare" size={16} />
            Compare
          </button>
        )}
        <FigmaMenu round={r} busy={busy} onRead={readFigma} onPicture={() => file.current!.click()} />
        {n === of && <Verdict ticket={t} round={r} n={n} />}
      </Bar>
      <FileInput ref={file} onPick={usePictureFile} />
      <div className="rev">
        <div className="canvas">
          <div className={cx('table', compare && 'cmp')}>
            {busy && (
              <p className="busy" role="status">
                Working on it
              </p>
            )}
            {compare ? (
              <>
                <Side title={`Round ${n - 1}`} round={before} phone={t.phone} />
                <Side title={`Round ${n}`} round={r} phone={t.phone} />
              </>
            ) : fullPicture(r) ? (
              <Design round={r} phone={t.phone} pins={roots} chosen={chosen} onChoose={choose} />
            ) : (
              <div className="none">
                <p>This round has no picture yet.</p>
                <button type="button" className="btn" onClick={() => file.current!.click()}>
                  Add a picture
                </button>
              </div>
            )}
          </div>
          {film}
        </div>
        <aside className="panel" ref={panel}>
          <div className="pn">
            <Editable className="p-title" label="Round title" value={r.title} onSave={(title) => patch('rounds', r.id, { title })} />
            <Editable
              multiline
              className="mut"
              label="What this round shows"
              placeholder="What does this round show?"
              value={r.what}
              onSave={(what) => patch('rounds', r.id, { what })}
            />
            <DecisionBox round={r} />
            <section className="fbs">
              <h3>
                Feedback <span className="mut">{roots.length || ''}</span>
              </h3>
              {roots.map((f, k) => (
                <Item
                  key={f.id}
                  feedback={f}
                  n={k + 1}
                  replies={feedback.filter((x) => x.re === f.id)}
                  chosen={chosen === f.id}
                  onChoose={() => setChosen(f.id)}
                />
              ))}
              {!roots.length && (
                <p className="mut">{fullPicture(r) ? 'Click anywhere on the design to leave feedback there.' : 'Nothing yet.'}</p>
              )}
            </section>
          </div>
          <div className="say">
            <AddLine button="Add" placeholder="Add feedback" onAdd={(text) => choose(addFeedback(r, text).id)} />
          </div>
        </aside>
      </div>
    </>
  );
}

/* The top strip */
function Verdict({ ticket: t, round: r, n }: { ticket: Ticket; round: Round; n: number }) {
  const settle = (status: 'approved' | 'changes') => {
    const undo = () => {
      patch('rounds', r.id, { status: r.status ?? '', said: r.said ?? null });
      patch('tickets', t.id, { stage: t.stage });
    };
    patch('rounds', r.id, { status, said: { who: get().me, at: now() } });
    patch('tickets', t.id, { stage: status === 'approved' ? 'done' : 'refine' });
    toast(status === 'approved' ? `Round ${n} approved and handed off` : 'Changes asked for', 'Undo', undo);
  };
  if (r.status === 'approved')
    return (
      <span className="okd">
        <Symbol name="check" size={16} weight={2.4} />
        Approved
      </span>
    );
  return (
    <>
      <button type="button" className="btn" onClick={() => settle('changes')}>
        Ask for changes
      </button>
      <button type="button" className="btn pri" onClick={() => settle('approved')}>
        Approve
      </button>
    </>
  );
}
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

/* The table */
const isPhone = (r: Round, phone?: boolean) => (phone && !r.wide) || (!!r.h && !!r.w && r.h > r.w * 1.5);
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

function Design({
  round: r,
  phone,
  pins,
  chosen,
  onChoose,
}: {
  round: Round;
  phone?: boolean;
  pins: Feedback[];
  chosen: string;
  onChoose: (id: string) => void;
}) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const place = (e: MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    setSpot({ x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 });
  };
  return (
    <div className={cx('art', isPhone(r, phone) && 'ph')}>
      <div className="hit" onClick={place}>
        <img src={fullPicture(r)} alt={r.title} decoding="sync" draggable={false} />
      </div>
      {pins.map(
        (f, i) =>
          f.x != null && (
            <button
              type="button"
              key={f.id}
              className={cx('pin', chosen === f.id && 'on', f.ok != null && 'kept')}
              style={{ left: `${f.x}%`, top: `${f.y}%` }}
              aria-label={`Feedback ${i + 1}: ${f.text}`}
              onClick={() => onChoose(f.id)}
            >
              {i + 1}
            </button>
          ),
      )}
      {spot && (
        <>
          <span className="pin on" style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
            {pins.length + 1}
          </span>
          <PinForm
            key={`${spot.x} ${spot.y}`}
            spot={spot}
            onClose={() => setSpot(null)}
            onAdd={(text) => {
              setSpot(null);
              onChoose(addFeedback(r, text, spot).id);
            }}
          />
        </>
      )}
    </div>
  );
}
function PinForm({ spot, onAdd, onClose }: { spot: Spot; onAdd: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const add = () => text.trim() && onAdd(text.trim());
  return (
    <form
      className={cx('pinf', spot.x > 50 && 'l')}
      style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <textarea
        ref={box}
        rows={2}
        aria-label="Feedback here"
        placeholder="What do you see here?"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey) return;
          e.preventDefault();
          add();
        }}
      />
      <div className="row">
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
        <span className="grow" />
        <button className="btn sml pri" disabled={!text.trim()}>
          Add
        </button>
      </div>
    </form>
  );
}

function Film({
  ticket: t,
  rounds,
  at,
  onOpen,
  onAdd,
}: {
  ticket: Ticket;
  rounds: Round[];
  at: number;
  onOpen: (i: number) => void;
  onAdd: () => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useCentred(strip, at);
  return (
    <div className="film">
      <div ref={strip}>
        {rounds.map((r, i) => (
          <button
            type="button"
            key={r.id}
            className={cx(i === at && 'on')}
            aria-label={`Round ${i + 1}: ${r.title}`}
            aria-pressed={i === at}
            {...press(() => onOpen(i))}
          >
            <Picture round={r} phone={t.phone && !r.wide} />
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      <IconButton icon="plus" label="Next round" onClick={onAdd} />
    </div>
  );
}
function useCentred(strip: RefObject<HTMLDivElement | null>, at: number) {
  useEffect(() => {
    const box = strip.current!;
    const el = box.children[at] as HTMLElement | undefined;
    if (el) box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
  }, [strip, at]);
}

/* The side panel */
/** One quiet line until there is a decision to keep. */
function DecisionBox({ round: r }: { round: Round }) {
  const rounds = useRounds(r.t);
  const picked = rounds.findIndex((x) => x.id === r.pick);
  return (
    <section className="dec">
      <h3>Decision</h3>
      <Editable
        className="dn"
        label="Decision"
        placeholder="Write what you decided"
        value={r.dec}
        onSave={(dec) => patch('rounds', r.id, { dec })}
      />
      {(r.dec || r.why) && (
        <Editable
          multiline
          className="mut"
          label="Why"
          placeholder="And why?"
          value={r.why}
          onSave={(why) => patch('rounds', r.id, { why })}
        />
      )}
      {picked >= 0 && (
        <button type="button" className="ghost" onClick={() => go(`${r.t}~${picked + 1}`)}>
          Went with round {picked + 1}
        </button>
      )}
    </section>
  );
}

function Item({
  feedback: f,
  n,
  replies,
  chosen,
  onChoose,
}: {
  feedback: Feedback;
  n: number;
  replies: Feedback[];
  chosen: boolean;
  onChoose: () => void;
}) {
  const person = usePerson();
  const save = (change: Partial<Feedback>) => patch('feedback', f.id, change);
  const remove = () => {
    drop('feedback', f.id);
    toast('Feedback deleted', 'Undo', () => put('feedback', f));
  };
  return (
    <article data-id={f.id} className={cx('fb', chosen && 'on')} onClick={onChoose}>
      <header>
        {f.x != null ? <span className="pin still">{n}</span> : <Avatar who={f.who} />}
        <b>{person(f.who).name}</b>
        <span className="mut">
          {f.src !== 'review' && `${f.src}, `}
          {when(f.at)}
        </span>
        <span className="grow" />
        <IconButton icon="x" size={14} className="act" label="Delete this feedback" onClick={remove} />
      </header>
      <p>{f.text}</p>
      {replies.map((r) => (
        <p className="re" key={r.id}>
          <b>{person(r.who).first}</b> {r.text}
        </p>
      ))}
      {f.ok == null ? (
        <div className="row tight">
          <button type="button" className="btn sml" onClick={() => save({ ok: true })}>
            Changed it
          </button>
          <button type="button" className="btn sml" onClick={() => save({ ok: false })}>
            Kept it
          </button>
        </div>
      ) : (
        <div className="out">
          <button type="button" className={cx(f.ok && 'yes')} title="Decide again" onClick={() => save({ ok: null })}>
            {f.ok ? 'Changed' : 'Kept'}
          </button>
          <Editable
            multiline
            className="mut"
            label="What was done about it"
            placeholder={f.ok ? 'What changed because of it?' : 'Why did it stay?'}
            value={f.did}
            onSave={(did) => save({ did })}
          />
        </div>
      )}
    </article>
  );
}
