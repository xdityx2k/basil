// The records on the shelf, with their covers. The middle of a cover is also the label on the record.
import type { ReactNode } from 'react';
import type { SoundId } from './sounds.ts';

export interface Disc {
  id: SoundId;
  name: string;
  about: string;
  cover: ReactNode;
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const Cover = ({ paper, children }: { paper: string; children: ReactNode }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill={paper} />
    {children}
  </svg>
);

export const DISCS: Disc[] = [
  {
    id: 'sunday',
    name: 'Slow Sunday',
    about: 'A soft beat to work to',
    cover: (
      <Cover paper="#f4e3c8">
        <circle cx="50" cy="46" r="27" fill="#ef6a4c" />
        {range(5).map((i) => (
          <rect key={i} y={50 + i * 6} width="100" height={1.4 + i * 0.9} fill="#f4e3c8" />
        ))}
      </Cover>
    ),
  },
  {
    id: 'keys',
    name: 'Soft keys',
    about: 'A few warm notes',
    cover: (
      <Cover paper="#5b3fd0">
        {range(7).map((i) => (
          <rect
            key={i}
            x={10 + i * 11.6}
            y={22 + ((i * 17) % 30)}
            width="9"
            height="90"
            rx="4.5"
            fill={['#ffd25e', '#ff8fb3', '#8fd0ff'][i % 3]}
          />
        ))}
      </Cover>
    ),
  },
  {
    id: 'rain',
    name: 'Rain',
    about: 'On a window',
    cover: (
      <Cover paper="#274060">
        {range(24).map((i) => (
          <rect
            key={i}
            x={((i * 37) % 100) - 2}
            y={((i * 53) % 96) - 8}
            width="2.4"
            height={12 + ((i * 7) % 12)}
            rx="1.2"
            fill="#a9cdf0"
            opacity={0.35 + ((i * 13) % 60) / 100}
          />
        ))}
      </Cover>
    ),
  },
  {
    id: 'waves',
    name: 'Waves',
    about: 'A slow shore',
    cover: (
      <Cover paper="#d9f0ea">
        {['#7fd0c6', '#3aa9a8', '#1b7f8c', '#0f5367'].map((c, i) => (
          <path key={c} fill={c} d={`M0 ${36 + i * 16}q12.5 -11 25 0t25 0t25 0t25 0V100H0Z`} />
        ))}
      </Cover>
    ),
  },
  {
    id: 'hush',
    name: 'Hush',
    about: 'Deep and even',
    cover: (
      <Cover paper="#15152b">
        {range(5).map((i) => (
          <circle key={i} cx="50" cy="50" r={42 - i * 8} fill="#8d86ff" opacity={0.1 + i * 0.09} />
        ))}
        <circle cx="50" cy="50" r="9" fill="#f4efff" />
      </Cover>
    ),
  },
];
export const SPOTIFY_COVER = (
  <Cover paper="#1ed760">
    {[0, 1, 2].map((i) => (
      <path
        key={i}
        d={`M${24 + i * 3.5} ${39 + i * 14}q${27 - i * 3} ${-10 + i * 1.5} ${52 - i * 7} ${4 - i * 0.4}`}
        fill="none"
        stroke="#0b2b16"
        strokeWidth={8 - i * 1.2}
        strokeLinecap="round"
      />
    ))}
  </Cover>
);
