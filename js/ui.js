import { html, useState, useEffect, useRef } from './preact-htm.js';
import { S, STAGES, put, patch, drop, ensureTag, safeImg } from './store.js';

const P = { plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4', x: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5l4.5 4.5L19 7.5', back: 'M15 5l-7 7 7 7', edit: 'M5 19h3.5L19 8.5 15.5 5 5 15.5V19Z', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7', out: 'M8 6h10v10M18 6 6 18', list: 'M4 7h16M4 12h16M4 17h16' };
export const G = ({ n, s = 18, w = 1.8 }) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${P[n]} /></svg>`;
export const Icon = ({ n, s = 24 }) => html`<img class="ic" src=${`icons/${n}.webp`} width=${s} height=${s} alt="" />`;

export const Ring = ({ stage, s = 14 }) => { const i = STAGES.findIndex((x) => x.id === stage), f = i / 4, r = 3.4, c = 2 * Math.PI * r;
  return html`<svg width=${s} height=${s} viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill=${f === 1 ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.6" />${f === 1 ? html`<path d="m5.2 8.2 2 2 3.7-4.2" fill="none" stroke="var(--bg)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />` : f > 0 && html`<circle cx="8" cy="8" r="${r / 2 + 0.2}" fill="none" stroke="currentColor" stroke-width="${r + 0.4}" stroke-dasharray="${(c / 2) * f * 1.06} 99" transform="rotate(-90 8 8)" />`}</svg>`; };
export const StagePill = ({ id }) => { const s = STAGES.find((x) => x.id === id) || STAGES[0]; return html`<span class="pill c${s.c}"><${Ring} stage=${s.id} />${s.name}</span>`; };
export const Av = ({ name, s = 26 }) => { const p = S.people.find((x) => x.name === name); return html`<span class="av" title=${name} style=${{ width: s + 'px', height: s + 'px', fontSize: s * 0.44 + 'px', background: /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : '#dcdce1' }}>${(name || '?')[0].toUpperCase()}</span>`; };
export const names = () => [...new Set([...S.people.map((p) => p.name), S.me])];
export const TagPills = ({ ids }) => { const t = (ids || []).map((i) => S.tags.find((x) => x.id === i)).filter(Boolean); return t.length ? html`<span class="tags">${t.map((x) => html`<span key=${x.id} class="pill c${+x.c || 0}">${x.name}</span>`)}</span>` : null; };
export const Check = ({ on, label, onClick }) => html`<button class="ckb" role="checkbox" aria-checked=${!!on} aria-label=${label} onClick=${onClick}><span class="ck ${on ? 'on' : ''}"><${G} n="check" s=${14} w=${2.6} /></span></button>`;
export const Switch = ({ on, label, onClick }) => html`<button class="sw" role="switch" aria-checked=${!!on} aria-label=${label} onClick=${onClick}></button>`;
export const Seg = ({ value, options, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button key=${String(v)} class=${v === value ? 'on' : ''} aria-pressed=${v === value} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;

export const cover = (t) => { const r = (t.rounds || []).filter((x) => safeImg(x.img)); return r[r.length - 1]; };
export const Pic = ({ t, r, cls = '' }) => { const src = safeImg(r?.img); return html`<span class="pic ${t?.phone ? 'ph' : ''} ${cls}" style=${r?.crop ? { '--at': '0%' } : r?.low ? { '--at': '42%' } : null}>${src ? html`<img src=${src} alt="" loading="lazy" />` : html`<span class="blank">No design yet</span>`}</span>`; };

// Text that saves when you leave it. Typing is never overwritten by someone else's change.
export function Edit({ value, onSave, label, cls = '', placeholder, multi }) {
  const [v, set] = useState(value || ''); const focus = useRef(false);
  useEffect(() => { if (!focus.current) set(value || ''); }, [value]);
  return html`<textarea class=${cls} rows="1" aria-label=${label} placeholder=${placeholder} value=${v} onFocus=${() => (focus.current = true)} onInput=${(e) => set(e.target.value)}
    onKeyDown=${(e) => { if (e.key === 'Enter' && (!multi || e.metaKey || e.ctrlKey)) { e.preventDefault(); e.target.blur(); } if (e.key === 'Escape') { e.stopPropagation(); e.target.blur(); } }}
    onBlur=${() => { focus.current = false; const n = v.trim(); if (n !== (value || '')) { if (n || multi) onSave(n); else set(value || ''); } }}></textarea>`;
}
export function AddLine({ placeholder, onAdd, icon = true, button }) {
  const [v, set] = useState(''); const go = (e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); set(''); } };
  return html`<form class=${button ? 'field' : 'add'} onSubmit=${go}>${icon && html`<span class="plus"><${G} n="plus" /></span>`}<input aria-label=${placeholder} placeholder=${placeholder} value=${v} onInput=${(e) => set(e.target.value)} enterkeyhint="done" />${(button || v.trim()) && html`<button class="btn ${v.trim() ? 'pri' : ''}" disabled=${!v.trim()}>${button || 'Add'}</button>`}</form>`;
}
export function Sheet({ onClose, label, cls = '', children }) {
  const ref = useRef();
  useEffect(() => { const last = document.activeElement; (ref.current.querySelector('[data-first]') || ref.current.querySelector('input,textarea,button'))?.focus(); return () => last?.focus?.(); }, []);
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } if (e.key === 'Tab') { const f = [...ref.current.querySelectorAll('button:not(:disabled),input,textarea,select,a[href]')]; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } };
  return html`<div class="veil" onMouseDown=${(e) => e.target === e.currentTarget && onClose()} onKeyDown=${key}><div class="sheet ${cls}" ref=${ref} role="dialog" aria-modal="true" aria-label=${label}>${children}</div></div>`;
}

let toastFn = () => {}; export const onToast = (f) => (toastFn = f); export const toast = (text, act, fn) => toastFn({ text, act, fn, k: Date.now() });

/* Tags: anyone can make, rename, recolour or delete them, right where they use them. */
export function TagPicker({ ids, onChange }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [ed, setEd] = useState(null); const ref = useRef();
  useEffect(() => { if (!open) return; const f = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, [open]);
  const list = S.tags.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase())), exact = S.tags.some((t) => t.name.toLowerCase() === q.trim().toLowerCase());
  const flip = (id) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const make = () => { const id = ensureTag(q); if (!ids.includes(id)) onChange([...ids, id]); setQ(''); };
  const del = (t) => { drop('tags', t.id); setEd(null); toast(`${t.name} deleted`, 'Undo', () => put('tags', t)); };
  return html`<span class="row wrap" style="gap:6px;position:relative" ref=${ref} onKeyDown=${(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}><${TagPills} ids=${ids} /><button class="ghost" style=${ids.length ? { marginInlineStart: 0 } : null} aria-expanded=${open} onClick=${() => setOpen(!open)}>${ids.length ? 'Edit tags' : 'Add tags'}</button>
  ${open && html`<div class="menu"><input class="q" autofocus ref=${(n) => n && !n.dataset.f && ((n.dataset.f = 1), n.focus())} placeholder="Find or make a tag" aria-label="Find or make a tag" value=${q} onInput=${(e) => setQ(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); if (q.trim() && !exact) make(); else if (list[0]) { flip(list[0].id); setQ(''); } } }} />
    <ul style="max-height:270px;overflow:auto">${list.map((t) => ed === t.id
      ? html`<li key=${t.id} style="display:block;padding:4px"><input class="q" aria-label="Tag name" value=${t.name} onChange=${(e) => e.target.value.trim() && patch('tags', t.id, { name: e.target.value.trim() })} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); setEd(null); } }} /><div class="dots">${[0, 1, 2, 3, 4, 5, 6, 7].map((c) => html`<button key=${c} class="c${c} ${c === t.c ? 'on' : ''}" aria-label=${'Colour ' + (c + 1)} aria-pressed=${c === t.c} onClick=${() => patch('tags', t.id, { c })}></button>`)}</div><div class="row"><button class="ghost grow" style="margin:0;color:var(--red)" onClick=${() => del(t)}>Delete tag</button><button class="ghost" style="margin:0" onClick=${() => setEd(null)}>Done</button></div></li>`
      : html`<li key=${t.id}><button class="row grow" style="height:36px" role="checkbox" aria-checked=${ids.includes(t.id)} onClick=${() => flip(t.id)}><span class="pill c${+t.c || 0}">${t.name}</span>${ids.includes(t.id) && html`<${G} n="check" s=${15} />`}</button><button class="ib" aria-label=${'Edit ' + t.name} onClick=${() => setEd(t.id)}><${G} n="edit" s=${15} /></button></li>`)}
    ${q.trim() && !exact && html`<li><button class="row grow" style="height:36px" onClick=${make}>Create <span class="pill c0">${q.trim()}</span></button></li>`}</ul></div>`}</span>`;
}
