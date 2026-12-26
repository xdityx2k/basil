import { html, useState } from '../preact-htm.js';
import { decisions, longDay } from '../store.js';
import { G, Bar, Pic } from '../ui.js';
import { go } from '../nav.js';

export function Decisions() {
  const [q, set] = useState(''), all = decisions(), l = all.filter((d) => `${d.r.dec} ${d.r.why} ${d.t.title}`.toLowerCase().includes(q.trim().toLowerCase()));
  let day = '';
  return html`<${Bar} title="Decisions"><div class="find in"><${G} n="search" s=${16} /><input placeholder="Search decisions" aria-label="Search decisions" value=${q} onInput=${(e) => set(e.target.value)} /></div><//>
    <div class="body"><div class="page log">${l.map((d) => { const x = longDay(d.r.at), first = x !== day; day = x; const ph = (r) => d.t.phone && !r.wide, wide = (r) => (r.wide ? { img: r.wide } : r); return html`<article key=${d.r.id} class=${first ? 'first' : ''}><time class="mut">${first ? x : ''}</time>
        <button onClick=${() => go(`${d.t.id}~${d.n}`)}><span class="txt"><b>${d.r.dec}</b>${d.r.why && html`<span>${d.r.why}</span>`}<span class="mut">${d.t.title}, round ${d.n}</span></span><span class="ba"><${Pic} r=${wide(d.r)} phone=${ph(d.r)} />${d.to && html`<${G} n="next" s=${16} /><${Pic} r=${wide(d.to)} phone=${ph(d.to)} />`}</span></button></article>`; })}
      ${!l.length && html`<p class="empty">${all.length ? 'No decisions match.' : 'Write a decision on any round and it will be kept here, with the design that caused it.'}</p>`}</div></div>`;
}
