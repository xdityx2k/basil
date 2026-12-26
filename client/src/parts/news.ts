// Says so when someone writes to you while Basil is open.
import { useEffect, useRef } from 'react';
import { personIn } from '../data/people.ts';
import { get, useBasil } from '../data/store.ts';
import { now } from '../data/time.ts';
import { go, toast } from '../nav.ts';
import { here } from '../windows.ts';

export function useNews() {
  const letters = useBasil((s) => s.letters);
  const heard = useRef(now());
  useEffect(() => {
    const { me, people } = get();
    const fresh = letters.filter((l) => l.at > heard.current && l.who !== me && l.people.includes(me));
    const last = fresh.toSorted((a, b) => (a.at < b.at ? -1 : 1)).at(-1);
    if (!last) return;
    heard.current = last.at;
    const place = `inbox/${last.chat}`;
    if (here() !== place)
      toast(`${personIn(people, last.who).first}: ${last.text || 'shared something with you'}`, 'Open', () => go(place));
  }, [letters]);
}
