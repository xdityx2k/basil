// Flat symbols are for everything inside the window. The glass icons, drawn by tools/icons.mjs, belong to the dock and to other apps.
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
  person: 'M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5.5 19.5c.4-3.3 3-5 6.5-5s6.1 1.7 6.5 5',
  compare: 'M4.5 5.5H11v13H4.5zM13 5.5h6.5v13H13z',
  filter: 'M4.5 7h15M7.5 12h9M10.5 17h3',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1',
  inbox: 'M4 13.5 6.5 5.5h11L20 13.5v5H4zM4 13.5h4.5c.3 1.8 1.6 2.8 3.5 2.8s3.2-1 3.5-2.8H20',
  ticket: 'M4 7h16v3.3a1.8 1.8 0 0 0 0 3.5V17H4v-3.2a1.8 1.8 0 0 0 0-3.5zM14 7v10',
  review: 'M5 5.5h14V16h-6.5L8 19.5V16H5zM9 10.8l2 2 4-4',
  note: 'M5 5h14v9l-5 5H5zM14 19v-5h5',
  lanes: 'M4 6.5h9M8 12h8M12 17.5h8',
  gear: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  cursor: 'M6 4.5 18.5 11l-5.3 1.8L10.5 18z',
  hand: 'M8 12.5V7a1.4 1.4 0 0 1 2.8 0v4V5.5a1.4 1.4 0 0 1 2.8 0V11 6.5a1.4 1.4 0 0 1 2.8 0V13c0 4-1.6 6.5-5 6.5-2.5 0-3.7-1.2-5-3.5L4.8 13a1.3 1.3 0 0 1 2.2-1.3z',
  pen: 'M4.5 19.5c3-1 3.5-4 6-4.5M9 14 17.5 5l2 2L11 16z',
  trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5',
  copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4',
  minus: 'M5 12h14',
  calendar: 'M4.5 6h15v13.5h-15zM4.5 10h15M8.5 3.5V7M15.5 3.5V7',
  undo: 'M8.5 6 4.5 10l4 4M5 10h9a5 5 0 0 1 0 10h-3',
  page: 'M6.5 4h7.5L18 8v12H6.5zM9.5 11.5h5M9.5 15h5',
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
  <img className="icon" src={`icons/${name}.webp`} width={size} height={size} alt="" decoding="sync" draggable={false} />
);

const ICONS = 'agents basil figma inbox notes reviews settings team tickets today tomato whatsapp'.split(' ');
/** Fetches every glass icon once, so none of them can appear late. */
const fetched = ICONS.map((name) => Object.assign(new Image(), { src: `icons/${name}.webp` }));
void fetched;
