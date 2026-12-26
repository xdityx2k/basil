// The four animals, drawn from the front on one skeleton: the same body, head and face, with ears, tail, markings and colours of
// their own. Styles move the parts: styles/pet.css.
import { useId, type CSSProperties, type ReactNode } from 'react';
import type { PetKind } from '../../../../../shared/model.ts';

interface Look {
  /** From the lit side to the side in the shade. */
  coat: [string, string, string];
  pale: string;
  dark: string;
  inner: string;
  iris: string;
  nose: string;
  collar: string;
}
const LOOKS: Record<PetKind, Look> = {
  cat: {
    coat: ['#c3c9da', '#98a0b8', '#6f7793'],
    pale: '#f6f5f8',
    dark: '#6a7190',
    inner: '#f3b6bd',
    iris: '#3fae7a',
    nose: '#e88b98',
    collar: '#e5484d',
  },
  dog: {
    coat: ['#fbdca6', '#eebb74', '#cc8f48'],
    pale: '#fff6e8',
    dark: '#a4652f',
    inner: '#c98a58',
    iris: '#5b3a21',
    nose: '#35261f',
    collar: '#2f80f7',
  },
  rabbit: {
    coat: ['#ffffff', '#f3eaf0', '#d5c3d2'],
    pale: '#ffffff',
    dark: '#d9c4d3',
    inner: '#f7b9c6',
    iris: '#7b4b57',
    nose: '#ee8fa3',
    collar: '#8a63f0',
  },
  fox: {
    coat: ['#ffab62', '#f07d2c', '#c6530f'],
    pale: '#fff7ee',
    dark: '#4a2a22',
    inner: '#5b332a',
    iris: '#6d3d12',
    nose: '#2b1b18',
    collar: '#12a594',
  },
};

const HEAD = 'M120 46C160 46 180 66 180 95C180 127 156 142 120 142C84 142 60 127 60 95C60 66 80 46 120 46Z';
const BODY = 'M120 122C146 122 160 142 166 168C172 196 160 216 120 216C80 216 68 196 74 168C80 142 94 122 120 122Z';

/** One side is drawn; the other is its mirror image. */
const Both = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 240 0)">{children}</g>
  </>
);
interface Fills extends Look {
  coatFill: string;
  headFill: string;
}
const EARS: Record<PetKind, (f: Fills) => ReactNode> = {
  cat: (f) => (
    <g className="ear">
      <path d="M66 82C60 56 62 34 68 28C74 24 98 40 108 54Z" fill={f.headFill} />
      <path d="M72 70C69 54 70 44 73 40C78 40 90 49 96 56Z" fill={f.inner} />
    </g>
  ),
  dog: (f) => (
    <g className="ear floppy">
      <path d="M84 54C62 48 46 66 42 92C39 114 48 128 58 126C70 123 74 100 80 82Z" fill={f.dark} />
      <path d="M78 60C62 60 52 76 50 96C49 108 52 116 57 116C64 114 68 96 74 80Z" fill="#fff" opacity="0.1" />
    </g>
  ),
  rabbit: (f) => (
    <g className="ear long">
      <path d="M82 62C66 34 66 2 78 -8C92 -16 108 12 110 52Z" fill={f.headFill} />
      <path d="M86 52C76 32 75 10 81 3C90 0 100 22 101 48Z" fill={f.inner} />
    </g>
  ),
  fox: (f) => (
    <g className="ear">
      <path d="M62 84C54 52 54 26 62 18C72 16 98 36 110 54Z" fill={f.headFill} />
      <path d="M58 48C55 32 57 22 62 18C68 17 78 24 88 33C76 36 66 40 58 48Z" fill={f.dark} />
      <path d="M70 70C65 54 66 44 69 40C77 41 88 50 94 57Z" fill={f.pale} />
    </g>
  ),
};
const TAILS: Record<PetKind, (f: Fills) => ReactNode> = {
  cat: (f) => <path d="M152 200C196 206 212 178 200 148" fill="none" stroke={f.coatFill} strokeWidth="17" strokeLinecap="round" />,
  dog: (f) => <path d="M150 196C184 196 196 176 198 154" fill="none" stroke={f.coatFill} strokeWidth="19" strokeLinecap="round" />,
  rabbit: (f) => <circle cx="168" cy="196" r="15" fill={f.pale} stroke={f.dark} strokeWidth="1.5" />,
  fox: (f) => (
    <>
      <path d="M146 206C190 214 222 184 214 136C212 126 202 126 196 134C184 154 170 164 150 172Z" fill={f.coatFill} />
      <path d="M216 152C216 140 214 134 212 130C208 126 200 128 196 134C191 142 186 148 180 153C190 160 204 162 216 152Z" fill={f.pale} />
    </>
  ),
};
const MARKS: Record<PetKind, (f: Fills) => ReactNode> = {
  cat: (f) => (
    <>
      <path d="M120 48V64M107 50L110 62M133 50L130 62" stroke={f.dark} strokeWidth="6" strokeLinecap="round" />
      <Both>
        <path d="M63 96L75 98M65 110L76 109" stroke={f.dark} strokeWidth="5" strokeLinecap="round" />
      </Both>
      <path d="M120 98C140 98 152 112 148 126C144 138 132 142 120 142C108 142 96 138 92 126C88 112 100 98 120 98Z" fill={f.pale} />
    </>
  ),
  dog: (f) => (
    <>
      <path
        d="M113 48C113 74 104 92 100 108C96 128 106 142 120 142C134 142 144 128 140 108C136 92 127 74 127 48C122 45 118 45 113 48Z"
        fill={f.pale}
      />
      <path d="M130 74C140 62 164 66 168 88C170 104 158 112 146 108C134 104 124 86 130 74Z" fill={f.dark} opacity="0.55" />
    </>
  ),
  rabbit: (f) => <ellipse cx="120" cy="120" rx="27" ry="19" fill={f.pale} />,
  fox: (f) => (
    <>
      <ellipse cx="120" cy="136" rx="22" ry="16" fill={f.pale} />
      <Both>
        <path d="M61 94C78 92 98 100 108 112C114 119 120 122 120 142C88 142 60 128 60 98Z" fill={f.pale} />
      </Both>
    </>
  ),
};

export type Doing = '' | 'waiting' | 'eating' | 'happy';
interface Props {
  kind: PetKind;
  /** 0 is very thin, 100 is round. */
  weight?: number;
  weak?: boolean;
  asleep?: boolean;
  doing?: Doing;
}
export function PetArt({ kind, weight = 50, weak, asleep, doing = '' }: Props) {
  const id = useId();
  const look = LOOKS[kind];
  const f: Fills = { ...look, coatFill: `url(#${id}c)`, headFill: `url(#${id}h)` };
  const [lit, coat, shade] = look.coat;
  const fat = (weight - 50) / 50;
  const shape = {
    '--wide': 1 + fat * (fat > 0 ? 0.3 : 0.34),
    '--cheeks': 1 + fat * 0.07,
  } as CSSProperties;
  const shut = asleep || doing === 'happy' || doing === 'eating';
  return (
    <svg
      className={`animal ${kind} ${doing} ${weak ? 'weak' : ''} ${asleep ? 'asleep' : ''}`}
      viewBox="0 -14 240 254"
      style={shape}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}h`} cx="0.38" cy="0.22" r="0.85">
          <stop stopColor={lit} />
          <stop offset="0.55" stopColor={coat} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
        <radialGradient id={`${id}c`} gradientUnits="userSpaceOnUse" cx="100" cy="140" r="110">
          <stop stopColor={lit} />
          <stop offset="0.5" stopColor={coat} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
        <clipPath id={`${id}b`}>
          <path d={BODY} />
        </clipPath>
        <clipPath id={`${id}f`}>
          <path d={HEAD} />
        </clipPath>
      </defs>
      <ellipse className="ground" cx="120" cy="218" rx="64" ry="8" />
      <g className="tail">{TAILS[kind](f)}</g>
      <g className="trunk">
        <Both>
          <path d="M82 214C62 214 60 186 74 174C88 166 100 184 98 204C98 212 92 214 82 214Z" fill={f.coatFill} />
          <ellipse cx="84" cy="212" rx="17" ry="8.5" fill={kind === 'fox' ? look.dark : look.pale} />
        </Both>
        <path d={BODY} fill={f.coatFill} />
        <g clipPath={`url(#${id}b)`}>
          <ellipse cx="120" cy="178" rx="27" ry="42" fill={look.pale} />
          <ellipse cx="120" cy="140" rx="46" ry="16" fill="#1c1030" opacity="0.17" />
          <g className="ribs">
            <Both>
              <path d="M82 168Q92 173 101 170M80 180Q91 185 101 182M81 192Q91 196 100 194" />
            </Both>
          </g>
        </g>
        <Both>
          <path d="M98 170C96 186 96 198 97 208C98 217 117 217 117 208C118 194 117 180 115 168Z" fill={f.coatFill} />
          <path d="M96.6 203C96 218 118 218 117.4 203C113 200 101 200 96.6 203Z" fill={kind === 'fox' ? look.dark : look.pale} />
          <path d="M104 209V214M110 209V214" stroke="#1c1030" opacity="0.28" strokeWidth="1.6" strokeLinecap="round" />
        </Both>
      </g>
      <g className="head">
        <path d="M84 134Q120 154 156 134L154 143Q120 162 86 143Z" fill={look.collar} />
        <circle cx="120" cy="153" r="6.5" fill="#ffd35c" stroke="#c28a12" strokeWidth="1" />
        <g className="face">
          <Both>{EARS[kind](f)}</Both>
          <path d={HEAD} fill={f.headFill} />
          <g clipPath={`url(#${id}f)`}>
            {MARKS[kind](f)}
            <ellipse cx="100" cy="58" rx="34" ry="12" fill="#fff" opacity="0.2" transform="rotate(-14 100 58)" />
          </g>
          <Both>
            <ellipse className="blush" cx="80" cy="111" rx="9" ry="5.5" />
          </Both>
          <Eye x={96} iris={look.iris} shut={shut} weak={weak} lid={f.headFill} />
          <Eye x={144} iris={look.iris} shut={shut} weak={weak} lid={f.headFill} />
          {kind === 'cat' && (
            <Both>
              <path d="M92 116L68 112M92 121L69 124" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
            </Both>
          )}
          <path d="M112 107Q120 103 128 107Q126 115 120 116Q114 115 112 107Z" fill={look.nose} />
          <ellipse cx="117" cy="107.6" rx="3" ry="1.4" fill="#fff" opacity="0.55" />
          <g className="mouth">
            <ellipse className="open" cx="120" cy="125" rx="8" ry="7" fill="#7a2233" />
            <path className="tongue" d="M114 126Q120 122 126 126Q126 133 120 133Q114 133 114 126Z" fill="#f58a9b" />
            <path
              className="line"
              d={weak ? 'M120 116V120M110 127Q120 119 130 127' : 'M120 116V120M108 119Q113 127 120 121Q127 127 132 119'}
              fill="none"
              stroke="#3a2430"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        </g>
      </g>
    </svg>
  );
}

function Eye({ x, iris, shut, weak, lid }: { x: number; iris: string; shut?: boolean; weak?: boolean; lid: string }) {
  if (shut) return <path d={`M${x - 10} 93Q${x} 83 ${x + 10} 93`} fill="none" stroke="#2a1c28" strokeWidth="3.6" strokeLinecap="round" />;
  return (
    <g className="eye">
      <ellipse cx={x} cy="91" rx="11" ry="12.5" fill="#fff" />
      <g className="gaze">
        <ellipse cx={x} cy="91.5" rx="9.2" ry="11" fill={iris} />
        <ellipse cx={x} cy="91.5" rx="6.4" ry="8.4" fill="#17101a" />
        <circle cx={x - 3} cy="87" r="3.4" fill="#fff" />
        <circle cx={x + 3.4} cy="96" r="1.7" fill="#fff" opacity="0.75" />
      </g>
      {weak && <path d={`M${x - 13} 76H${x + 13}V90Q${x} 87 ${x - 13} 90Z`} fill={lid} />}
    </g>
  );
}

/* What each of them eats */
const MEALS: Record<PetKind, ReactNode> = {
  cat: (
    <>
      <path d="M8 20C14 9 28 9 34 19L41 12C42 18 42 23 41 28L34 21C28 31 14 31 8 20Z" fill="#5fb4e8" />
      <path d="M8 20C14 9 28 9 34 19C26 17 16 17 8 20Z" fill="#fff" opacity="0.35" />
      <circle cx="15" cy="18" r="1.8" fill="#17324a" />
      <path d="M21 14Q24 20 21 26" stroke="#2f82b8" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </>
  ),
  dog: (
    <>
      <path
        d="M14 28C10 34 3 31 5 25C-1 24 1 16 8 18L30 13C30 6 39 5 40 11C47 12 45 20 38 20Z"
        transform="translate(1 1)"
        fill="#fff3dc"
        stroke="#d9b98a"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </>
  ),
  rabbit: (
    <>
      <path
        d="M30 14C38 8 41 5 43 4M30 14C36 13 41 13 44 14M30 14C31 8 32 4 32 2"
        stroke="#4aa84f"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path d="M33 11C28 7 21 11 16 19C11 27 6 34 4 38C10 37 18 33 25 28C33 22 37 16 33 11Z" fill="#ff8f3c" />
      <path d="M19 19L23 22M14 26L18 28" stroke="#d9651a" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  fox: (
    <>
      <path d="M22 14C24 7 29 4 34 4" stroke="#5a8f3a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="16" cy="24" r="9.5" fill="#c62b5b" />
      <circle cx="29" cy="22" r="9.5" fill="#de3e6d" />
      <circle cx="23" cy="32" r="9" fill="#e85480" />
      <g fill="#fff" opacity="0.6">
        <circle cx="13" cy="20.5" r="2.2" />
        <circle cx="26" cy="18.5" r="2.2" />
        <circle cx="20" cy="29" r="2" />
      </g>
    </>
  ),
};
export const Food = ({ kind }: { kind: PetKind }) => (
  <svg viewBox="0 0 46 42" fill="none" aria-hidden="true">
    {MEALS[kind]}
  </svg>
);

/** A bowl from the front, with its food piled up in it. `left` is how much is still there, from 0 to 1. */
export function Bowl({ kind, left, name }: { kind: PetKind; left: number; name: string }) {
  const { collar } = LOOKS[kind];
  return (
    <svg className="bowl" viewBox="0 0 120 62" aria-hidden="true">
      <ellipse cx="60" cy="57" rx="50" ry="4.5" fill="#1c1030" opacity="0.2" />
      <ellipse cx="60" cy="24" rx="46" ry="9" fill="#2b2238" opacity="0.72" />
      <g className="pile" style={{ transform: `translateY(${(1 - left) * 24}px)`, opacity: left ? 1 : 0 }}>
        {[
          [36, 19, -14],
          [52, 9, 8],
          [68, 11, -6],
          [82, 19, 16],
          [60, 19, 0],
        ].map(([x, y, turn], i) => (
          <g key={i} transform={`translate(${x! - 14} ${y! - 12}) rotate(${turn} 14 12) scale(0.62)`} fill="none">
            {MEALS[kind]}
          </g>
        ))}
      </g>
      <path d="M14 24C17 32 40 34 60 34C80 34 103 32 106 24L98 51C97 56 92 58 86 58H34C28 58 23 56 22 51Z" fill={collar} />
      <path d="M14 24C17 32 40 34 60 34C80 34 103 32 106 24L105 28C100 36 78 38 60 38C42 38 20 36 15 28Z" fill="#fff" opacity="0.35" />
      <text x="60" y="51" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff" letterSpacing="0.3">
        {name.slice(0, 10)}
      </text>
    </svg>
  );
}
