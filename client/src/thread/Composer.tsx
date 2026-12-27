// The box you write in. Enter sends, Shift and Enter starts a new line.
import { useRef, useState, type ReactNode } from 'react';
import { cx, IconButton } from '../parts/basics.tsx';
import { GrowingText } from '../parts/text.tsx';

interface Props {
  placeholder: string;
  onSend: (text: string) => void;
  /** Anything else to say with it, under the words. */
  children?: ReactNode;
  autoFocus?: boolean;
}
export function Composer({ placeholder, onSend, children, autoFocus }: Props) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const said = text.trim();
  const send = () => {
    if (!said) return;
    onSend(said);
    setText('');
  };
  // Pressing one of the choices leaves you ready to send.
  const backToWords = () => box.current!.querySelector('textarea')!.focus();
  return (
    <div className="composer" ref={box}>
      <GrowingText
        autoFocus={autoFocus}
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          send();
        }}
      />
      <div className="row" onClick={backToWords}>
        {children}
        <span className="grow" />
        <IconButton icon="arrowUp" size={17} label="Send" className={cx('send', said && 'ready')} disabled={!said} onClick={send} />
      </div>
    </div>
  );
}
