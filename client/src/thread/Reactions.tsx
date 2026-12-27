// Emoji under something someone said. Pressing one adds yours, pressing it again takes it back.
import { REACTION_IDS, REACTIONS, type Like, type ReactionId, type Who } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { useBasil } from '../data/store.ts';
import { react, useLikes } from '../data/talk.ts';
import { cx } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { Menu } from '../parts/overlay.tsx';

interface Props {
  on: string;
  /** The people in a private conversation. Leave it out for anything the team sees. */
  people?: Who[];
}

/** The ones people reach for most, within one press. */
const QUICK: ReactionId[] = ['up', 'love', 'party'];

export function Reactions({ on, people }: Props) {
  const likes = useLikes(on);
  if (!likes.length) return null;
  const given = Map.groupBy(likes, (l) => l.e);
  return (
    <div className="likes">
      {REACTION_IDS.filter((e) => given.has(e)).map((e) => (
        <Pill key={e} e={e} likes={given.get(e)!} onClick={() => react(on, e, people)} />
      ))}
      <MoreReactions on={on} people={people} />
    </div>
  );
}
function Pill({ e, likes, onClick }: { e: ReactionId; likes: Like[]; onClick: () => void }) {
  const me = useBasil((s) => s.me);
  const person = usePerson();
  const mine = likes.some((l) => l.who === me);
  const names = likes.map((l) => (l.who === me ? 'You' : person(l.who).first)).join(', ');
  return (
    <button
      type="button"
      className={cx('like', mine && 'on')}
      aria-pressed={mine}
      aria-label={`${names}: ${e}`}
      title={names}
      onClick={onClick}
    >
      <i>{REACTIONS[e]}</i>
      <span key={likes.length}>{likes.length}</span>
    </button>
  );
}

const MoreReactions = ({ on, people }: Props) => (
  <Menu className="ib like-more" label="React" button={<Symbol name="smile" size={17} />}>
    {(close) => <EmojiTray onPick={(e) => (react(on, e, people), close())} />}
  </Menu>
);
export const EmojiTray = ({ onPick }: { onPick: (e: ReactionId) => void }) => (
  <div className="emojis">
    {REACTION_IDS.map((e) => (
      <button type="button" key={e} aria-label={e} onClick={() => onPick(e)}>
        {REACTIONS[e]}
      </button>
    ))}
  </div>
);

/** What appears over something someone said while you point at it. */
export const QuickReactions = ({ on, people }: Props) => (
  <>
    {QUICK.map((e) => (
      <button type="button" key={e} className="quick" aria-label={`React with ${e}`} onClick={() => react(on, e, people)}>
        {REACTIONS[e]}
      </button>
    ))}
    <MoreReactions on={on} people={people} />
  </>
);
