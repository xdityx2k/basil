// Says so when someone writes to you, or about your work, while Basil is open.
import { useEffect, useRef } from 'react';
import type { Who } from '../../../shared/model.ts';
import { mutedNow, type AlertId } from '../data/alerts.ts';
import { personIn } from '../data/people.ts';
import { get, useBasil } from '../data/store.ts';
import { now } from '../data/time.ts';
import { go, toast } from '../nav.ts';
import { here } from '../where.ts';

interface Said {
  kind: AlertId;
  who: Who;
  text: string;
  at: string;
  /** Where to read it. */
  place: string;
}

export function useNews() {
  const letters = useBasil((s) => s.letters);
  const comments = useBasil((s) => s.comments);
  const feedback = useBasil((s) => s.feedback);
  const heard = useRef(now());
  useEffect(() => {
    const { me, people, tickets } = get();
    const isNew = (x: { at: string; who: Who }) => x.at > heard.current && personIn(people, x.who).id !== me;
    const isMine = (id: string) => personIn(people, tickets.find((t) => t.id === id)?.who ?? '').id === me;
    const fresh: Said[] = [
      ...letters
        .filter((l) => isNew(l) && l.people.includes(me))
        .map((l) => ({
          kind: 'letters' as const,
          who: l.who,
          text: l.text || 'shared something with you',
          at: l.at,
          place: `inbox/${l.chat}`,
        })),
      ...[...comments, ...feedback]
        .filter((c) => isNew(c) && isMine(c.t))
        .map((c) => ({ kind: 'talk' as const, who: c.who, text: c.text, at: c.at, place: c.t })),
    ];
    const last = fresh.toSorted((a, b) => (a.at < b.at ? -1 : 1)).at(-1);
    if (!last) return;
    heard.current = last.at;
    if (here() !== last.place && !mutedNow().includes(last.kind))
      toast(`${personIn(people, last.who).first}: ${last.text}`, 'Open', () => go(last.place));
  }, [letters, comments, feedback]);
}
