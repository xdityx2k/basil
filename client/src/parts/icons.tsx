// Symbols are for everything inside the window. Icons, modelled by tools/icons.py, belong to the dock and to other apps.
import { PATHS, type SymbolName } from './symbols.ts';

export type { SymbolName };
export const Symbol = ({ name, size = 18, weight = 1.5 }: { name: SymbolName; size?: number; weight?: number }) => (
  <svg
    className="sym"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={name === 'more' ? 2.6 : weight}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[name]} />
  </svg>
);

export const Icon = ({ name, size = 40 }: { name: string; size?: number }) => (
  <img className="icon" src={`icons/${name}.webp`} width={size} height={size} alt="" decoding="sync" draggable={false} />
);

const ICONS = 'agents basil figma home inbox music notes overview settings tickets today tomato toss weather whatsapp'.split(' ');
/** Fetches every icon once, so none of them can appear late. */
const fetched = ICONS.map((name) => Object.assign(new Image(), { src: `icons/${name}.webp` }));
void fetched;
