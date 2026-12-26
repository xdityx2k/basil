import { html, useState, useEffect, useRef, useLayoutEffect } from './preact-htm.js';
import { S, STAGES, stageOf, put, patch, drop, ensureTag, safeImg, person, roundsOf } from './store.js';

/* Flat symbols for everything inside the window. The 3D icons belong to the dock. */
const P = {
  plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4', x: 'M6.5 6.5l11 11M17.5 6.5l-11 11', check: 'M5 12.5l4.5 4.5L19 7.5',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', edit: 'M5 19h3.5L19 8.5 15.5 5 5 15.5V19Z', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7', out: 'M8 6h10v10M18 6 6 18',
  board: 'M4.5 5h4v14h-4zM10 5h4v9h-4zM15.500 5h4v11.500h-4z', list: 'M4 7h16M4 12h16M4 17h16', grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  chat: 'M5 6.500h14v9.500h-7.500L8 19v-3H5z', people: 'M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11ZM3.500 19c0-3 2.400-5 5.500-5s5.500 2 5.500 5M16 5.200a3 3 0 0 1 0 5.600M17.500 14.300c1.900.7 3 2.300 3 4.700',
  link: 'M10 14a4 4 0 0 0 5.700 0l2.800-2.800a4 4 0 0 0-5.700-5.700L11.500 6.800M14 10a4 4 0 0 0-5.700 0l-2.800 2.800a4 4 0 0 0 5.700 5.700l1.300-1.300', tag: 'M4.500 11.500v-7h7L20 13l-7 7zM8.500 8.500h.01', plug: 'M9 4v5M15 4v5M6.500 9h11v2.500a5.500 5.500 0 0 1-11 0zM12 17v3.500',
  lock: 'M6.500 11h11v8.500h-11zM9 11V8a3 3 0 0 1 6 0v3', pic: 'M4.500 5.500h15v13h-15zM5 16l4.500-4.500 3.500 3.500 2.500-2.500 4 4', h: 'M6 5v14M18 5v14M6 12h12', quote: 'M5 6v12M10 8h9M10 12h9M10 16h6', todo: 'M4.500 6.500l1.500 1.500 3-3M12 7h8M4.500 15.500l1.500 1.500 3-3M12 16h8', text: 'M5 6h14M12 6v13', bullet: 'M5 7h.01M5 12h.01M5 17h.01M9.500 7H20M9.500 12H20M9.500 17H20',
  refresh: 'M19 12a7 7 0 1 1-2.100-5M19 4.500V8h-3.500', spark: 'M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800z', me: 'M12 12a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM5.500 19.500c.4-3.300 3-5 6.500-5s6.100 1.700 6.500 5', compare: 'M4.500 5.500h6.500v13H4.500zM13 5.500h6.500v13H13z', down: 'M12 5v13M6.500 12.500 12 18l5.500-5.500',
};
export const G = ({ n, s = 18, w = 1.7 }) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${P[n]} /></svg>`;
export const Icon = ({ n, s = 40 }) => html`<img class="ic" src=${`icons/${n}.webp`} width=${s} height=${s} alt="" draggable="false" />`;

export function Ring({ stage, s = 15 }) {
  const i = Math.max(0, STAGES.findIndex((x) => x.id === stage)), f = i / 4, r = 3, c = 2 * Math.PI * r;
  return html`<svg class="ring s${i}" width=${s} height=${s} viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6.4" fill=${f === 1 ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.7" stroke-dasharray=${f === 0 ? '2 2.02' : null} />
    ${f === 1 ? html`<path d="m5.200 8.200 2 2 3.700-4.200" fill="none" stroke="var(--bg)" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" />`
      : f > 0 && html`<circle cx="8" cy="8" r=${r / 2 + 0.1} fill="none" stroke="currentColor" stroke-width=${r + 0.2} stroke-dasharray=${`${(c / 2) * f * 1.07} 99`} transform="rotate(-90 8 8)" />`}</svg>`;
}
export const Av = ({ who, s = 24 }) => { const p = person(who); return html`<span class="av" title=${p.name} style=${{ width: s + 'px', height: s + 'px', fontSize: Math.max(11, s * 0.43) + 'px', background: p.tint }}>${p.name[0].toUpperCase()}</span>`; };
export const Tag = ({ t }) => html`<span class="tag"><i class="d${+t.c || 0}"></i>${t.name}</span>`;
export const Tags = ({ ids }) => { const l = (ids || []).map((i) => S.tags.find((x) => x.id === i)).filter(Boolean); return l.length ? html`<span class="tags">${l.map((t) => html`<${Tag} key=${t.id} t=${t} />`)}</span>` : null; };
export const Check = ({ on, label, onClick }) => html`<button class="ckb" role="checkbox" aria-checked=${!!on} aria-label=${label} onClick=${onClick}><span class="ck ${on ? 'on' : ''}"><${G} n="check" s=${13} w=${3} /></span></button>`;
export const Switch = ({ on, label, onClick, disabled }) => html`<button class="sw" role="switch" aria-checked=${!!on} aria-label=${label} disabled=${disabled} onClick=${onClick}></button>`;
export const Seg = ({ value, options, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>${options.map(([v, t, icon]) => html`<button key=${String(v)} class=${v === value ? 'on' : ''} aria-pressed=${v === value} aria-label=${t} title=${icon ? t : null} onClick=${() => onChange(v)}>${icon ? html`<${G} n=${icon} s=${17} />` : t}</button>`)}</div>`;

// The top strip every screen shares.
export const Bar = ({ title, back, sub, children }) => html`<header class="bar">${back && html`<button class="ib" aria-label="Back" onClick=${back}><${G} n="back" /></button>`}<div class="t"><h1>${title}</h1>${sub && html`<span class="mut">${sub}</span>`}</div><span class="grow"></span>${children}</header>`;

export const thumb = (r) => safeImg(r?.thumb) || safeImg(r?.img);
export const Pic = ({ r, phone, cls = '' }) => {
  const src = thumb(r), tall = phone || (r?.h && r.w && r.h > r.w * 1.5);
  return html`<span class="pic ${tall ? 'tall' : ''} ${cls}" style=${tall && r?.low ? { '--at': '42%' } : null}>${src ? html`<img src=${src} alt="" loading="lazy" draggable="false" />` : html`<span class="blank">No picture yet</span>`}</span>`;
};
export const Stack = ({ t }) => { const n = roundsOf(t.id).length; return n ? html`<span class="mut nw">${n} ${n === 1 ? 'round' : 'rounds'}</span>` : null; };

export function grow(el) { if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }

// A plain text area that is always as tall as its text.
export function Area(p) { const ref = useRef(); useLayoutEffect(() => grow(ref.current), [p.value]); return html`<textarea ref=${ref} ...${p}></textarea>`; }

// Text that saves when you leave it. What you are typing is never replaced by someone else's change.
export function Edit({ value, onSave, label, cls = '', placeholder, multi, readonly }) {
  const [v, set] = useState(value || ''), ref = useRef(), focus = useRef(false);
  useEffect(() => { if (!focus.current) set(value || ''); }, [value]);
  useLayoutEffect(() => grow(ref.current), [v]);
  useEffect(() => { let w = 0; const f = new ResizeObserver(([e]) => { if (Math.abs(e.contentRect.width - w) > 1) { w = e.contentRect.width; grow(ref.current); } }); f.observe(ref.current); return () => { f.disconnect(); }; }, []);
  return html`<textarea ref=${ref} class="edit ${cls}" rows="1" aria-label=${label} placeholder=${placeholder} value=${v} readonly=${readonly} onFocus=${() => (focus.current = true)} onInput=${(e) => set(e.target.value)}
    onKeyDown=${(e) => { if (e.key === 'Enter' && (!multi || e.metaKey || e.ctrlKey)) { e.preventDefault(); e.target.blur(); } if (e.key === 'Escape') { e.stopPropagation(); e.target.blur(); } }}
    onBlur=${() => { focus.current = false; const n = v.trim(); if (n !== (value || '')) { if (n || multi) onSave(n); else set(value || ''); } }}></textarea>`;
}
export function AddLine({ placeholder, onAdd, button, icon = true }) {
  const [v, set] = useState('');
  const go = (e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); set(''); } };
  return html`<form class=${button ? 'field' : 'add'} onSubmit=${go}>${icon && !button && html`<span class="plus"><${G} n="plus" s=${17} /></span>`}<input aria-label=${placeholder} placeholder=${placeholder} value=${v} onInput=${(e) => set(e.target.value)} enterkeyhint="done" />${(button || v.trim()) && html`<button class="btn sml ${v.trim() ? 'pri' : ''}" disabled=${!v.trim()}>${button || 'Add'}</button>`}</form>`;
}
export function Sheet({ onClose, label, cls = '', children }) {
  const ref = useRef();
  useEffect(() => { const last = document.activeElement; (ref.current.querySelector('[data-first]') || ref.current.querySelector('input,textarea,button'))?.focus(); return () => last?.focus?.(); }, []);
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    if (e.key !== 'Tab') return;
    const f = [...ref.current.querySelectorAll('button:not(:disabled),input,textarea,select,a[href]')].filter((x) => x.offsetParent), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };
  return html`<div class="veil" onMouseDown=${(e) => e.target === e.currentTarget && onClose()} onKeyDown=${key}><div class="sheet ${cls}" ref=${ref} role="dialog" aria-modal="true" aria-label=${label}>${children}</div></div>`;
}
let toastFn = () => {};
export const onToast = (f) => (toastFn = f);
export const toast = (text, act, fn) => toastFn({ text, act, fn, k: Date.now() + Math.random() });

// A menu that closes when you click away or press Escape.
export function Pop({ button, cls = '', label, children, align = 'start' }) {
  const [open, setOpen] = useState(false), ref = useRef();
  useEffect(() => { if (!open) return; const f = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, [open]);
  return html`<span class="popw" ref=${ref} onKeyDown=${(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}><button class=${cls} aria-label=${label} aria-expanded=${open} onClick=${() => setOpen(!open)}>${button}</button>${open && html`<div class="menu ${align}">${typeof children === 'function' ? children(() => setOpen(false)) : children}</div>`}</span>`;
}
const Row = ({ on, onClick, children }) => html`<li><button class="mi" role="menuitemradio" aria-checked=${!!on} onClick=${onClick}>${children}<span class="grow"></span>${on && html`<${G} n="check" s=${15} w=${2.2} />`}</button></li>`;
export const StagePick = ({ value, onChange, cls = 'chip' }) => html`<${Pop} cls=${cls} label=${'Stage: ' + stageOf(value).name} button=${html`<${Ring} stage=${value} />${stageOf(value).name}`}>${(close) => html`<ul role="menu">${STAGES.map((s) => html`<${Row} key=${s.id} on=${s.id === value} onClick=${() => { onChange(s.id); close(); }}><${Ring} stage=${s.id} />${s.name}<//>`)}</ul>`}<//>`;
export const WhoPick = ({ value, onChange, cls = 'chip', any }) => html`<${Pop} cls=${cls} label=${'Designer: ' + (value ? person(value).name : 'Everyone')} button=${value ? html`<${Av} who=${value} s=${20} />${person(value).first}` : html`<${G} n="me" s=${16} />Everyone`}>${(close) => html`<ul role="menu">${any && html`<${Row} on=${!value} onClick=${() => { onChange(''); close(); }}>Everyone<//>`}${S.people.map((p) => html`<${Row} key=${p.id} on=${p.id === person(value).id} onClick=${() => { onChange(p.id); close(); }}><${Av} who=${p.id} s=${22} />${person(p.id).name}<//>`)}</ul>`}<//>`;

/* Tags: anyone can make, rename, recolour or delete them, right where they use them. */
export function TagPick({ ids = [], onChange, cls = 'chip' }) {
  const [q, setQ] = useState(''), [ed, setEd] = useState('');
  const list = S.tags.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase())), exact = S.tags.some((t) => t.name.toLowerCase() === q.trim().toLowerCase());
  const flip = (id) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const make = () => { const id = ensureTag(q); if (!ids.includes(id)) onChange([...ids, id]); setQ(''); };
  const has = ids.some((i) => S.tags.some((t) => t.id === i));
  return html`<${Pop} cls=${cls} label="Tags" button=${has ? html`<${Tags} ids=${ids} />` : html`<${G} n="tag" s=${16} />Tags`}>${() => html`
    <input class="q" ref=${(n) => n && !n.dataset.f && ((n.dataset.f = 1), n.focus())} placeholder="Find or make a tag" aria-label="Find or make a tag" value=${q} onInput=${(e) => setQ(e.target.value)}
      onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); if (q.trim() && !exact) make(); else if (list[0]) { flip(list[0].id); setQ(''); } } }} />
    <ul class="scr">${list.map((t) => (ed === t.id ? html`<${TagEdit} key=${t.id} t=${t} done=${() => setEd('')} />`
      : html`<li key=${t.id} class="two-b"><button class="mi" role="checkbox" aria-checked=${ids.includes(t.id)} onClick=${() => flip(t.id)}><${Tag} t=${t} /><span class="grow"></span>${ids.includes(t.id) && html`<${G} n="check" s=${15} w=${2.2} />`}</button><button class="ib" aria-label=${'Edit ' + t.name} onClick=${() => setEd(t.id)}><${G} n="edit" s=${15} /></button></li>`))}
      ${q.trim() && !exact && html`<li><button class="mi" onClick=${make}>Create “${q.trim()}”</button></li>`}</ul>`}<//>`;
}
export function TagEdit({ t, done }) {
  const del = () => {
    const used = S.tickets.filter((x) => (x.tags || []).includes(t.id)).length;
    drop('tags', t.id); done(); toast(`${t.name} deleted${used ? ` from ${used} ${used === 1 ? 'ticket' : 'tickets'}` : ''}`, 'Undo', () => put('tags', t));
  };
  return html`<li class="tag-ed"><input class="q" aria-label="Tag name" value=${t.name} onChange=${(e) => e.target.value.trim() && patch('tags', t.id, { name: e.target.value.trim() })} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); done(); } }} />
    <div class="dots">${[0, 1, 2, 3, 4, 5, 6, 7].map((c) => html`<button key=${c} class="d${c} ${c === t.c ? 'on' : ''}" aria-label=${'Colour ' + (c + 1)} aria-pressed=${c === t.c} onClick=${() => patch('tags', t.id, { c })}></button>`)}</div>
    <div class="row"><button class="ghost red" onClick=${del}>Delete tag</button><span class="grow"></span><button class="ghost" onClick=${done}>Done</button></div></li>`;
}
