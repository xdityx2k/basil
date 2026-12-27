// The box under a conversation. Enter sends, Shift and Enter starts a new line.
import { useState, type ReactNode } from 'react';
import { cx, IconButton } from './basics.tsx';
import { LinkCard } from './LinkCard.tsx';
import { ShareMenu } from './ShareMenu.tsx';
import { GrowingText } from './text.tsx';

/** What you have started to write, so looking at something else doesn't lose it. */
const unsent = new Map<string, { text: string; link?: string }>();

interface Props {
  id: string;
  placeholder: string;
  /** Whether it is clear who it goes to. */
  ready?: boolean;
  onSend: (text: string, link?: string) => void;
  children?: ReactNode;
}
export function ReplyBox({ id, placeholder, ready = true, onSend, children }: Props) {
  const [draft, setDraft] = useState(() => unsent.get(id) ?? { text: '' });
  const change = (next: typeof draft) => {
    setDraft(next);
    if (next.text || next.link) unsent.set(id, next);
    else unsent.delete(id);
  };
  const text = draft.text.trim();
  const full = ready && (!!text || !!draft.link);
  const submit = () => {
    if (!full) return;
    change({ text: '' });
    onSend(text, draft.link);
  };
  return (
    <div className="reply">
      <div>
        {children}
        {draft.link && <LinkCard link={draft.link} onRemove={() => change({ text: draft.text })} />}
        <GrowingText
          aria-label={placeholder}
          placeholder={placeholder}
          value={draft.text}
          onChange={(e) => change({ ...draft, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            submit();
          }}
        />
        <div className="row">
          <ShareMenu onPick={(link) => change({ ...draft, link })} />
          <span className="grow" />
          <IconButton icon="arrowUp" size={17} label="Send" className={cx('send', full && 'ready')} disabled={!full} onClick={submit} />
        </div>
      </div>
    </div>
  );
}
