// Talking to the server from the settings. Only the server version has accounts and agents.
import { friendly, get } from '../data/store.ts';
import { toast } from '../nav.ts';
import { Sheet } from './overlay.tsx';

export const call = <T = unknown,>(method: string, url: string, body: unknown = undefined) => get().backend.call!<T>(method, url, body);
export const attempt = async (work: () => Promise<unknown>, done?: string) => {
  try {
    await work();
    if (done) toast(done);
    return true;
  } catch (e) {
    toast(friendly(e, 'That didn’t work. Try again.'));
    return false;
  }
};

/** An address that is shown once, to be copied and sent. */
export function CopySheet({
  title,
  text,
  value,
  what,
  onClose,
}: {
  title: string;
  text: string;
  value: string;
  what: string;
  onClose: () => void;
}) {
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => toast(`${what} copied`),
      () => toast('Copying is blocked here. Select the text and copy it.'),
    );
  return (
    <Sheet label={title} onClose={onClose}>
      <h2>{title}</h2>
      <p className="mut">{text}</p>
      <input className="inp" readOnly aria-label={what} value={value} onFocus={(e) => e.target.select()} />
      <div className="row">
        <span className="grow" />
        <button type="button" className="btn" onClick={onClose}>
          Done
        </button>
        <button type="button" className="btn pri" onClick={copy}>
          Copy {what.toLowerCase()}
        </button>
      </div>
    </Sheet>
  );
}
