// A new round, from a Figma frame, a picture, or nothing yet.
import { useRef, useState } from 'react';
import { figmaRef, type Round, type Ticket } from '../../../shared/model.ts';
import { uploadDesign } from '../data/pictures.ts';
import { drop, friendly, useBasil } from '../data/store.ts';
import { addRound, captureFigma, useRounds } from '../data/work.ts';
import { go, toast } from '../nav.ts';
import { plural } from '../parts/basics.tsx';
import { FileInput } from '../parts/FileInput.tsx';
import { Sheet } from '../parts/overlay.tsx';

export function NextRound({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const canRead = useBasil((s) => !!s.backend.figma);
  const { id } = ticket;
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const n = useRounds(id).length + 1;
  const isFrame = !!figmaRef(url);

  const start = (round?: Partial<Round>) => {
    const r = addRound(id, round);
    onClose();
    go(id);
    return r;
  };
  const capture = async () => {
    if (!isFrame || busy) return;
    const figma = url.trim();
    if (!canRead) {
      start({ figma });
      return toast('Iteration started. Add a picture, because Figma isn’t connected here.');
    }
    setError('');
    setBusy('Getting the frame');
    const r = addRound(id, { figma });
    try {
      const comments = await captureFigma(r);
      toast(comments ? `Captured with ${plural(comments, 'comment')}` : 'Captured. There are no comments on it yet.');
      onClose();
      go(id);
    } catch (e) {
      drop('rounds', r.id);
      setError(friendly(e, 'That didn’t work. Try again.'));
      setBusy('');
    }
  };
  const addPicture = async (picture: File) => {
    setBusy('Adding your picture');
    try {
      start(await uploadDesign(picture));
    } catch (e) {
      setError(friendly(e, 'That picture didn’t upload. Try a PNG or JPG under 20 MB.'));
      setBusy('');
    }
  };

  return (
    <Sheet label="New round" onClose={onClose}>
      <h2>
        Iteration {n} of {ticket.title}
      </h2>
      <label className="lab">
        Figma frame
        <input
          data-first
          className="inp"
          type="url"
          placeholder="Paste a link to the frame"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => e.key === 'Enter' && void capture()}
        />
      </label>
      <p className="mut">Basil saves how the frame looks now, and every comment on it.</p>
      {error && (
        <p className="red" role="alert">
          {error}
        </p>
      )}
      <FileInput ref={file} onPick={addPicture} />
      <div className="row wrap">
        <button type="button" className="btn" disabled={!!busy} onClick={() => file.current!.click()}>
          Use a picture
        </button>
        <button type="button" className="btn" disabled={!!busy} onClick={() => start()}>
          Start empty
        </button>
        <span className="grow" />
        <button type="button" className="btn pri" disabled={!isFrame || !!busy} onClick={capture}>
          {busy || 'Capture'}
        </button>
      </div>
    </Sheet>
  );
}
