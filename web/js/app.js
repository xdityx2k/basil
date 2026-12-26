import { html, render, useState, useEffect, useReducer } from './preact-htm.js';
import { S, subscribe, setBackend, be, stageOf, ticket, decisions, makeTicket, addTask, readTags, drop, roundsOf } from './store.js';
import { G, Icon, Sheet, StagePick, WhoPick, TagPick, Switch, toast, onToast, Area } from './ui.js';
import { go, compose, onCompose } from './nav.js';
import { Today, Tasks } from './pages/today.js';
import { Tickets, Ticket } from './pages/tickets.js';
import { Reviews, Review } from './pages/review.js';
import { Notes } from './pages/notes.js';
import { Inbox } from './pages/inbox.js';
import { Decisions } from './pages/decisions.js';
import { Settings } from './pages/settings.js';
import { Auth } from './pages/auth.js';

const APPS = [['today', 'Today', Today], ['inbox', 'Inbox', Inbox], ['tasks', 'Tasks', Tasks], ['notes', 'Notes', Notes], ['tickets', 'Tickets', Tickets], ['reviews', 'Reviews', Reviews], ['decisions', 'Decisions', Decisions], ['settings', 'Settings', Settings]];
const PHONE = ['today', 'notes', 'tickets', 'reviews'];

function Compose({ init, onClose }) {
  const [f, setF] = useState({ title: init.title || '', brief: init.brief || '', tags: init.tags || [], who: S.me, stage: init.stage || 'brief', tom: false }), set = (c) => setF({ ...f, ...c });
  const save = () => {
    const r = readTags(f.title); if (!r.title) return;
    const t = makeTicket({ ...f, title: r.title, brief: f.brief.trim(), tags: [...new Set([...f.tags, ...r.ids])], tom: f.tom ? 'TOM' : '' });
    if (init.task) drop('tasks', init.task.id);
    onClose(); toast(`${t.no} created`, 'Open', () => go(t.id));
  };
  return html`<${Sheet} label="New ticket" cls="comp" onClose=${onClose}><${Area} data-first rows="1" class="c-title" aria-label="Title" placeholder="What needs designing?" value=${f.title} onInput=${(e) => set({ title: e.target.value })} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} />
    <${Area} rows="3" aria-label="Brief" placeholder="Add a brief" value=${f.brief} onInput=${(e) => set({ brief: e.target.value })} />
    <div class="row wrap"><${StagePick} value=${f.stage} onChange=${(stage) => set({ stage })} /><${WhoPick} value=${f.who} onChange=${(who) => set({ who })} /><${TagPick} ids=${f.tags} onChange=${(tags) => set({ tags })} /><label class="chip lbl"><${Icon} n="tomato" s=${20} />Tomato<${Switch} on=${f.tom} label="Show in Tomato" onClick=${() => set({ tom: !f.tom })} /></label></div>
    <div class="row foot-r"><span class="grow"></span><button class="btn" onClick=${onClose}>Cancel</button><button class="btn pri" disabled=${!f.title.trim()} onClick=${save}>Create ticket</button></div><//>`;
}
function Search({ onClose }) {
  const [q, set] = useState(''), [i, setI] = useState(0), s = q.trim().toLowerCase(), hit = (x) => String(x || '').toLowerCase().includes(s);
  const rows = [
    ...S.tickets.filter((t) => hit(t.title + ' ' + t.no)).map((t) => ({ k: t.id, icon: 'tickets', a: t.title, b: t.no, f: () => go(t.id) })),
    ...(s ? [...S.mynotes, ...S.notes].filter((n) => hit(n.title) || (n.blocks || []).some((b) => hit(b.x))).map((n) => ({ k: n.id, icon: 'notes', a: n.title || 'New note', b: 'Note', f: () => go('notes/' + n.id) })) : []),
    ...(s ? decisions().filter((d) => hit(d.r.dec)).map((d) => ({ k: d.r.id, icon: 'decisions', a: d.r.dec, b: d.t.title, f: () => go(`${d.t.id}~${d.n}`) })) : []),
    ...APPS.filter((n) => s && hit(n[1])).map(([k, n]) => ({ k, icon: k, a: n, b: '', f: () => go(k) }))].slice(0, 8);
  if (s) rows.push({ k: '+t', icon: 'tickets', a: `New ticket: ${q.trim()}`, b: '', f: () => compose({ title: q.trim() }) }, { k: '+k', icon: 'tasks', a: `New task: ${q.trim()}`, b: '', f: () => { addTask(q); toast('Added to my tasks'); } });
  const run = (r) => { if (r) { onClose(); r.f(); } };
  const key = (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((i + 1) % rows.length); } if (e.key === 'ArrowUp') { e.preventDefault(); setI((i - 1 + rows.length) % rows.length); } if (e.key === 'Enter') { e.preventDefault(); run(rows[i]); } };
  return html`<${Sheet} label="Search" cls="pal" onClose=${onClose}><div class="pq"><${G} n="search" s=${20} /><input data-first placeholder="Search or create" aria-label="Search or create" value=${q} onInput=${(e) => { set(e.target.value); setI(0); }} onKeyDown=${key} /></div>
    <ul>${rows.map((r, j) => html`<li key=${r.k}><button class=${j === i ? 'on' : ''} onMouseMove=${() => j !== i && setI(j)} onClick=${() => run(r)}><${Icon} n=${r.icon} s=${28} /><span class="grow one">${r.a}</span><span class="mut nw">${r.b}</span></button></li>`)}</ul><//>`;
}

function App() {
  const [, tick] = useReducer((x) => x + 1, 0), [route, setRoute] = useState(location.hash.slice(1)), [comp, setComp] = useState(null), [pal, setPal] = useState(false), [all, setAll] = useState(false), [msg, setMsg] = useState(null);
  useEffect(() => subscribe(tick), []);
  useEffect(() => { onToast(setMsg); onCompose(setComp); const f = () => { setRoute(location.hash.slice(1)); setAll(false); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg?.k]);
  useEffect(() => {
    const f = (e) => {
      if (S.auth || !S.ready) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(true); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('.veil')) return;
      if (e.key === 'c') { e.preventDefault(); setComp({}); }
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);
  if (S.auth) return html`<div class="desk"><${Auth} route=${route} /></div>`;

  const [head, rest] = (route || 'today').split('/'), [id, rnd] = head.split('~'), app = APPS.find((a) => a[0] === id), t = !app && ticket(id), rev = t && rnd && roundsOf(t.id).length > 0;
  const on = app ? id : rev ? 'reviews' : 'tickets', count = { inbox: S.messages.length };
  const Page = app?.[2];
  const badge = (k) => count[k] > 0 && html`<span class="badge">${count[k]}</span>`;
  return html`<div class="desk"><main class="win ${rev ? 'full' : ''}">
      ${S.note && html`<p class="warn" role="status">${S.note}</p>`}
      ${!S.ready ? html`<div class="load" role="status"><${Icon} n="basil" s=${72} /><span class="vh">Opening Basil</span></div>`
        : rev ? html`<${Review} key=${t.id} t=${t} at=${+rnd - 1} />` : t ? html`<${Ticket} key=${t.id} t=${t} />` : Page ? html`<${Page} key=${id} id=${rest} />`
        : html`<div class="load"><p>That ticket is gone.</p><button class="btn" onClick=${() => go('tickets')}>See all tickets</button></div>`}</main>
    <nav class="dock" aria-label="Main"><button class="app" aria-label="Search" onClick=${() => setPal(true)}><span class="glyph"><${G} n="search" s=${24} w=${2} /></span><span class="tip">Search ⌘K</span></button><i></i>
      ${APPS.map(([k, n]) => html`<button key=${k} class="app ${on === k ? 'on' : ''}" aria-label=${count[k] ? `${n}, ${count[k]} new` : n} aria-current=${on === k ? 'page' : null} onClick=${() => go(k)}><${Icon} n=${k} s=${54} />${badge(k)}<span class="tip">${n}</span></button>`)}</nav>
    <nav class="tabs" aria-label="Main">${APPS.filter((a) => PHONE.includes(a[0])).map(([k, n]) => html`<button key=${k} class=${on === k && !all ? 'on' : ''} aria-current=${on === k ? 'page' : null} onClick=${() => go(k)}><${Icon} n=${k} s=${34} />${n}</button>`)}<button class=${all || !PHONE.includes(on) ? 'on' : ''} aria-expanded=${all} onClick=${() => setAll(!all)}><span class="quad">${['inbox', 'tasks', 'decisions', 'settings'].map((k) => html`<${Icon} key=${k} n=${k} s=${15} />`)}</span>More${badge('inbox')}</button></nav>
    ${all && html`<div class="home" onClick=${() => setAll(false)}><div>${APPS.map(([k, n]) => html`<button key=${k} onClick=${() => { setAll(false); go(k); }}><${Icon} n=${k} s=${62} />${badge(k)}${n}</button>`)}<button onClick=${() => setPal(true)}><span class="glyph"><${G} n="search" s=${28} w=${2} /></span>Search</button></div></div>`}
    ${comp && html`<${Compose} init=${comp} onClose=${() => setComp(null)} />`}${pal && html`<${Search} onClose=${() => setPal(false)} />`}
    ${msg && html`<div class="toast" role="status" key=${msg.k}><span>${msg.text}</span>${msg.act && html`<button onClick=${() => { msg.fn(); setMsg(null); }}>${msg.act}</button>`}</div>`}</div>`;
}
render(html`<${App} />`, document.getElementById('app'));

(async () => {
  let b = null;
  if (window.claude?.use) b = await (await import('./claude.js')).claudeBackend();
  else b = await (await import('./api.js')).serverBackend();
  if (!b) b = await (await import('./sample.js')).sampleBackend();
  setBackend(b); b.start();
})();
