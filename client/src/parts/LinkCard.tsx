// Something in Basil that was shared in a message, as a card that opens it.
import type { ReactNode } from 'react';
import { stageOf } from '../../../shared/model.ts';
import { useBasil } from '../data/store.ts';
import { coverOf, useProject, useRounds, useTicket } from '../data/work.ts';
import { go } from '../nav.ts';
import { IconButton, Picture, plural, ProjectMark, Ring } from './basics.tsx';
import { Symbol } from './icons.tsx';

interface Shown {
  mark: ReactNode;
  name: string;
  detail: string;
  picture?: ReactNode;
}
function useShown(link: string): Shown | undefined {
  const [page = '', n] = link.split('~');
  const ticket = useTicket(page);
  const rounds = useRounds(page);
  const project = useProject(page.startsWith('projects/') ? page.slice(9) : '');
  const inProject = useBasil((s) => (project ? s.tickets.filter((t) => t.project === project.id).length : 0));
  if (project) return { mark: <ProjectMark project={project} />, name: project.name, detail: plural(inProject, 'ticket') };
  if (!ticket) return;
  const round = n ? rounds[Number(n) - 1] : coverOf(rounds);
  return {
    mark: <Ring stage={ticket.stage} size={16} />,
    name: ticket.title,
    detail: n ? `${ticket.no}, iteration ${n}` : `${ticket.no}, ${stageOf(ticket.stage).name}`,
    picture: round?.img && <Picture round={round} phone={ticket.phone && !round.wide} />,
  };
}

export function LinkCard({ link, onRemove }: { link: string; onRemove?: () => void }) {
  const shown = useShown(link);
  if (!shown)
    return (
      <p className="linkcard gone">
        <Symbol name="lock" size={16} />
        This was deleted, or you don’t have access to it.
      </p>
    );
  return (
    <div className="linkcard">
      <button type="button" disabled={!!onRemove} onClick={() => go(link)}>
        {shown.picture && <span className="lc-pic">{shown.picture}</span>}
        <span className="lc-name">
          {shown.mark}
          <b className="one">{shown.name}</b>
        </span>
        <span className="mut">{shown.detail}</span>
      </button>
      {onRemove && <IconButton icon="x" size={14} label="Don’t share this" onClick={onRemove} />}
    </div>
  );
}
