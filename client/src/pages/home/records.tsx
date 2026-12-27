// The records in the crate, with their covers. The middle of a cover is also the label on the record.
import type { ReactNode } from 'react';
import type { DiscId } from '../../data/music.ts';

export interface Disc {
  id: DiscId;
  name: string;
  about: string;
  /** The colours the room takes from it: far away, and near the player. */
  room: [string, string];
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
    room: ['#3a1d16', '#c9684a'],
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
    id: 'chai',
    name: 'Chai at four',
    about: 'Warm keys, lazy drums',
    room: ['#2a1a12', '#b27b43'],
    cover: (
      <Cover paper="#d98b45">
        <path d="M24 44h44v14a22 22 0 0 1-44 0Z" fill="#fff4e2" />
        <path d="M68 48h5a8 8 0 0 1 0 16h-6" fill="none" stroke="#fff4e2" strokeWidth="5" />
        {range(3).map((i) => (
          <path key={i} d={`M${35 + i * 11} 36q-5-6 0-11t0-11`} fill="none" stroke="#7a3d14" strokeWidth="3.4" strokeLinecap="round" />
        ))}
      </Cover>
    ),
  },
  {
    id: 'rooftop',
    name: 'Rooftop, 11 pm',
    about: 'City lights and a walking bass',
    room: ['#0e1230', '#5a4aa8'],
    cover: (
      <Cover paper="#221d4d">
        <circle cx="72" cy="26" r="11" fill="#ffd98a" />
        {range(6).map((i) => (
          <g key={i} transform={`translate(${i * 17 - 1} ${58 + ((i * 23) % 26)})`}>
            <rect width="16" height="60" fill={['#5a4aa8', '#7b63d6', '#41348a'][i % 3]} />
            {range(6).map((k) => (
              <rect
                key={k}
                x={3 + (k % 2) * 6}
                y={5 + Math.floor(k / 2) * 9}
                width="4"
                height="5"
                fill="#ffd98a"
                opacity={(i + k) % 3 ? 0.9 : 0.15}
              />
            ))}
          </g>
        ))}
      </Cover>
    ),
  },
  {
    id: 'keys',
    name: 'Soft keys',
    about: 'A piano in the next room',
    room: ['#1d1440', '#6a4fe0'],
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
    id: 'monsoon',
    name: 'Monsoon desk',
    about: 'Slow, grey and cosy',
    room: ['#10202c', '#3f7f8f'],
    cover: (
      <Cover paper="#1f4a5c">
        <path d="M14 52a36 36 0 0 1 72 0Z" fill="#ff7d66" />
        <path d="M32 52a18 34 0 0 1 36 0Z" fill="#ffa593" />
        <path d="M50 18v56a7 7 0 0 0 14 0" fill="none" stroke="#fdf0dc" strokeWidth="3.6" strokeLinecap="round" />
        {range(9).map((i) => (
          <path
            key={i}
            d={`M${8 + ((i * 31) % 88)} ${62 + ((i * 17) % 30)}l-3 9`}
            stroke="#9fd6e6"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        ))}
      </Cover>
    ),
  },
  {
    id: 'nightbus',
    name: 'Night bus',
    about: 'Half asleep, last row',
    room: ['#0b1622', '#23628c'],
    cover: (
      <Cover paper="#0e2436">
        {range(4).map((i) => (
          <rect
            key={i}
            x={-10 + i * 6}
            y={20 + i * 9}
            width={120 - i * 20}
            height="3"
            rx="1.5"
            fill={['#ff5d5d', '#ffb14d', '#ffe08a', '#7fd4ff'][i]}
          />
        ))}
        <rect x="22" y="58" width="62" height="25" rx="6" fill="#ffcf4a" />
        {range(3).map((i) => (
          <rect key={i} x={28 + i * 17} y="63" width="13" height="9" rx="2" fill="#0e2436" />
        ))}
        <circle cx="37" cy="84" r="5.5" fill="#e9eef2" />
        <circle cx="69" cy="84" r="5.5" fill="#e9eef2" />
      </Cover>
    ),
  },
  {
    id: 'planes',
    name: 'Paper planes',
    about: 'Light on its feet',
    room: ['#12323a', '#4fb8b0'],
    cover: (
      <Cover paper="#8fdcd2">
        <path d="M20 58L82 24L62 78L48 62Z" fill="#fff" />
        <path d="M82 24L48 62V80L57 69Z" fill="#d5efec" />
        <path d="M8 86q14-16 30-15" fill="none" stroke="#fff" strokeWidth="2.6" strokeDasharray="2 6" strokeLinecap="round" />
      </Cover>
    ),
  },
  {
    id: 'bluehour',
    name: 'Blue hour',
    about: 'The very slow one',
    room: ['#0c1433', '#3c5fc4'],
    cover: (
      <Cover paper="#24408f">
        <circle cx="50" cy="42" r="17" fill="#f6d9c0" />
        {['#3d62bd', '#2f4fa3', '#1b3275', '#101f4e'].map((c, i) => (
          <path key={c} fill={c} d={`M0 ${50 + i * 12}q25 ${i % 2 ? 9 : -11} 50 0t50 0V100H0Z`} />
        ))}
      </Cover>
    ),
  },
];
export const discOf = (id: DiscId) => DISCS.find((d) => d.id === id)!;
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
