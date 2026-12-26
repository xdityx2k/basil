// The Tickets window: projects and sprints on the left, and the tickets, or the one you opened, beside them.
import { useWindowed } from '../data/look.ts';
import { useProject, useRounds, useTicket } from '../data/work.ts';
import { useRoute } from '../nav.ts';
import { cx } from '../parts/basics.tsx';
import { Missing } from './Missing.tsx';
import { ProjectPage } from './Project.tsx';
import { Review } from './Review.tsx';
import { TicketPage } from './Ticket.tsx';
import { Places, Tickets } from './Tickets.tsx';

const LIST = ['tickets', 'reviews', 'projects'];

export function TicketsApp() {
  const { page, rest, round } = useRoute();
  const ticket = useTicket(page);
  const rounds = useRounds(page);
  const project = useProject(page === 'projects' ? rest : '');
  const windowed = useWindowed();
  const listed = LIST.includes(page) && !project;

  if (ticket && round && rounds.length) return <Review key={ticket.id} ticket={ticket} at={round - 1} />;
  return (
    <div className={cx('withside', windowed && 'has-side')}>
      {windowed && (
        <nav className="side source" aria-label="Projects and sprints">
          <header className="bar" />
          <div className="scr">
            <Places />
          </div>
        </nav>
      )}
      <div className="pane">
        {/* The list stays built behind a ticket, so going back is immediate. */}
        <div className={cx('screen', listed && 'on')} inert={!listed}>
          <Tickets />
        </div>
        {ticket && <TicketPage key={ticket.id} ticket={ticket} />}
        {project && <ProjectPage key={project.id} project={project} />}
        {!ticket && !project && !listed && <Missing />}
      </div>
    </div>
  );
}
