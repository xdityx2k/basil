// Writing to someone, from the inbox or from the ticket, design or project you want them to see.
import { useState, type KeyboardEvent } from 'react';
import { send } from '../data/inbox.ts';
import { usePerson } from '../data/people.ts';
import { useBasil } from '../data/store.ts';
import { closeOverlay, go, toast, type Outgoing } from '../nav.ts';
import { here } from '../windows.ts';
import { LinkCard } from './LinkCard.tsx';
import { Sheet } from './overlay.tsx';
import { ShareMenu } from './ShareMenu.tsx';
import { GrowingText } from './text.tsx';
import { ToField } from './ToField.tsx';

export function NewMessage({ start }: { start: Outgoing }) {
  const person = usePerson();
  const isLink = useBasil((s) => s.backend.kind === 'claude');
  const [to, setTo] = useState(start.to ?? []);
  const [link, setLink] = useState(start.link);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const ready = to.length > 0 && (!!text.trim() || !!link);
  const submit = () => {
    if (!ready) return;
    const { chat } = send({ to, subject: subject.trim(), text: text.trim(), link });
    closeOverlay();
    const open = () => go(`inbox/${chat}`);
    if (here().startsWith('inbox')) open();
    else toast(`Sent to ${to.map((p) => person(p).first).join(', ')}`, 'Open', open);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
  };
  return (
    <Sheet label="New message" className="letter-new" glass onClose={closeOverlay}>
      <div className="letter-in" onKeyDown={onKeyDown}>
        <ToField value={to} onChange={setTo} focus={!start.to} />
        <input
          className="subject"
          aria-label="Subject"
          placeholder="Subject (optional)"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
        <GrowingText
          data-first={start.to ? true : undefined}
          aria-label="Message"
          placeholder={link ? 'Say something about it' : 'Write a message'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {link && <LinkCard link={link} onRemove={() => setLink(undefined)} />}
        <div className="row">
          <ShareMenu onPick={setLink} />
          <span className="mut grow">
            {isLink ? 'Basil shows it only to the people you send it to.' : 'Only the people you send it to can read it.'}
          </span>
          <button type="button" className="btn pri" disabled={!ready} onClick={submit}>
            Send
          </button>
        </div>
      </div>
    </Sheet>
  );
}
