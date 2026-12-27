// The widgets that show your work and the team's. Each opens the app it belongs to.
import type { ReactNode } from 'react';
import { TEAM_BOARD } from '../../../../../shared/model.ts';
import { PAPERS } from '../../../data/board.ts';
import { usePerson } from '../../../data/people.ts';
import { useBasil } from '../../../data/store.ts';
import { dayOf } from '../../../data/time.ts';
import { finish, useTodos } from '../../../data/todo.ts';
import { addTask, coverOf, roundsOf } from '../../../data/work.ts';
import { go, toast } from '../../../nav.ts';
import { AddLine, Check, cx, Picture, plural, Progress, ProjectMark } from '../../../parts/basics.tsx';
import type { BodyProps } from '../kinds.tsx';

const Title = ({ to, n, children }: { to: string; n?: number; children: ReactNode }) => (
  <h2>
    <button type="button" onClick={() => go(to)}>
      {children}
    </button>
    {!!n && <span>{n}</span>}
  </h2>
);
const Nothing = ({ children }: { children: ReactNode }) => <p className="nothing mut">{children}</p>;

export function DateWidget() {
  const day = dayOf();
  const due = useBasil((s) => s.tickets).filter((t) => t.due === day && t.stage !== 'done').length;
  const d = new Date();
  return (
    <button type="button" className="fill date" onClick={() => go('inbox')}>
      <span className="red">{d.toLocaleDateString('en-GB', { weekday: 'long' })}</span>
      <b>{d.getDate()}</b>
      <span className="mut">{due ? `${plural(due, 'ticket')} due` : 'Nothing due'}</span>
    </button>
  );
}

/** The top of your inbox: check something off, or add to it. */
export function UpNextWidget({ size }: BodyProps) {
  const open = useTodos().filter((t) => !t.done);
  return (
    <>
      <Title to="inbox" n={open.length}>
        Up next
      </Title>
      <ul className="lines">
        {open.slice(0, size === 'l' ? 6 : 2).map((t) => (
          <li key={t.id} className={cx(t.unread && 'unread')}>
            <Check label={t.title} onClick={() => toast('Done', 'Undo', finish(t))} />
            <button type="button" className="one" onClick={() => go(`inbox/${t.id}`)}>
              {t.title}
            </button>
          </li>
        ))}
      </ul>
      {!open.length && <Nothing>You’re all caught up.</Nothing>}
      {size === 'l' && <AddLine placeholder="Add a task" onAdd={(text) => addTask(text)} />}
    </>
  );
}

export function ReviewWidget({ size }: BodyProps) {
  useBasil((s) => s.rounds);
  const person = usePerson();
  const waiting = useBasil((s) => s.tickets).filter((t) => t.stage === 'feedback');
  return (
    <>
      <Title to="tickets" n={waiting.length}>
        In review
      </Title>
      {waiting.length ? (
        <ul className="covers">
          {waiting.slice(0, size === 'l' ? 2 : 3).map((t) => (
            <li key={t.id}>
              <button type="button" title={t.title} onClick={() => go(t.id)}>
                <Picture round={coverOf(roundsOf(t.id))} phone={t.phone} />
                {size === 'l' && (
                  <span>
                    <b className="one">{t.title}</b>
                    <span className="mut">{person(t.who).first}</span>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Nothing>No design is waiting for feedback.</Nothing>
      )}
    </>
  );
}

export function ProjectsWidget({ size }: BodyProps) {
  const tickets = useBasil((s) => s.tickets);
  const open = useBasil((s) => s.projects).filter((p) => !p.done);
  return (
    <>
      <Title to="projects">Projects</Title>
      <ul className="lines proj">
        {open.slice(0, size === 'l' ? 4 : 2).map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => go(`projects/${p.id}`)}>
              <ProjectMark project={p} />
              <span className="one grow">{p.name}</span>
              <Progress tickets={tickets.filter((t) => t.project === p.id)} />
            </button>
          </li>
        ))}
      </ul>
      {!open.length && <Nothing>No projects yet.</Nothing>}
    </>
  );
}

export function BoardWidget({ size }: BodyProps) {
  const notes = useBasil((s) => s.items)
    .filter((i) => i.kind === 'note' && i.text && (i.b ?? TEAM_BOARD.id) === TEAM_BOARD.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, size === 's' ? 2 : 4);
  return (
    <button type="button" className="fill postits" aria-label="Open the team board" onClick={() => go('notes')}>
      {notes.map((n) => (
        <span key={n.id} style={{ background: PAPERS[n.c ?? 0] }}>
          {n.text}
        </span>
      ))}
      {!notes.length && <span className="mut">Nothing on the board yet.</span>}
    </button>
  );
}
