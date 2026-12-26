/* Flat symbols for everything inside the window. The 3D icons belong to the dock. */
const PATHS = {
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  edit: 'M5 19h3.5L19 8.5 15.5 5 5 15.5V19Z',
  out: 'M8 6h10v10M18 6 6 18',
  board: 'M4.5 5h4v14h-4zM10 5h4v9h-4zM15.5 5h4v11.5h-4z',
  list: 'M4 7h16M4 12h16M4 17h16',
  chat: 'M5 6.5h14V16h-7.5L8 19v-3H5z',
  people:
    'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11ZM3.5 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5M16 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.9.7 3 2.3 3 4.7',
  link: 'M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.5 6.8M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3',
  tag: 'M4.5 11.5v-7h7L20 13l-7 7zM8.5 8.5h.01',
  plug: 'M9 4v5M15 4v5M6.5 9h11v2.5a5.5 5.5 0 0 1-11 0zM12 17v3.5',
  lock: 'M6.5 11h11v8.5h-11zM9 11V8a3 3 0 0 1 6 0v3',
  picture: 'M4.5 5.5h15v13h-15zM5 16l4.5-4.5 3.5 3.5 2.5-2.5 4 4',
  heading: 'M6 5v14M18 5v14M6 12h12',
  quote: 'M5 6v12M10 8h9M10 12h9M10 16h6',
  todo: 'M4.5 6.5 6 8l3-3M12 7h8M4.5 15.5 6 17l3-3M12 16h8',
  text: 'M5 6h14M12 6v13',
  bullet: 'M5 7h.01M5 12h.01M5 17h.01M9.5 7H20M9.5 12H20M9.5 17H20',
  refresh: 'M19 12a7 7 0 1 1-2.1-5M19 4.5V8h-3.5',
  person: 'M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5.5 19.5c.4-3.3 3-5 6.500-5s6.100 1.700 6.500 5',
  compare: 'M4.5 5.500H11v13H4.500zM13 5.500h6.500v13H13z',
  filter: 'M4.500 7h15M7.500 12h9M10.500 17h3',
} as const;
export type SymbolName = keyof typeof PATHS;

export const Symbol = ({ name, size = 18, weight = 1.7 }: { name: SymbolName; size?: number; weight?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={weight}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[name]} />
  </svg>
);

export const Icon = ({ name, size = 40 }: { name: string; size?: number }) => (
  <img className="icon" src={`icons/${name}.webp`} width={size} height={size} alt="" draggable={false} />
);
