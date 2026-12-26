import { html, useState, useEffect, useLayoutEffect, useRef } from '../preact-htm.js';
import { S, be, put, patch, drop, newId, now, when, person, addTask, safeImg, ticket } from '../store.js';
import { G, Av, Bar, Check, Pop, Switch, grow, toast } from '../ui.js';
import { go, compose } from '../nav.js';

// A note is a list of blocks: p text, h heading, li bullet, todo to-do, q quote, img picture.
const block = (t = 'p', x = '') => ({ k: newId('b'), t, x });
const SHORT = [[/^#{1,3} /, 'h'], [/^[-*] /, 'li'], [/^\[\s?\] /, 'todo'], [/^> /, 'q']];
const STYLES = [['p', 'Text', 'text'], ['h', 'Heading', 'h'], ['li', 'Bullet', 'bullet'], ['todo', 'To-do', 'todo'], ['q', 'Quote', 'quote']];
const collOf = (id) => (S.notes.some((n) => n.id === id) ? 'notes' : 'mynotes');
const plain = (n) => (n.blocks || []).filter((b) => b.t !== 'img').map((b) => b.x).filter(Boolean).join(' ');

export function Notes({ id }) {
  const [q, setQ] = useState('');
  const all = [...S.mynotes.map((n) => ({ ...n, own: true })), ...S.notes].sort((a, b) => (a.up < b.up ? 1 : -1));
  const hit = all.filter((n) => `${n.title} ${plain(n)}`.toLowerCase().includes(q.trim().toLowerCase()));
  const cur = all.find((n) => n.id === id) || (matchMedia('(min-width:821px)').matches ? hit[0] : null);
  const make = () => { const n = put('mynotes', { id: newId('n'), title: '', blocks: [block()], at: now(), up: now(), by: S.me, owner: S.me }); setQ(''); go('notes/' + n.id); };
  const Item = (n) => html`<button key=${n.id} class="ni ${cur?.id === n.id ? 'on' : ''}" aria-current=${cur?.id === n.id} onClick=${() => go('notes/' + n.id)}><b>${n.title || 'New note'}</b><span class="mut one">${when(n.up)}<span> ${plain(n).slice(0, 80) || 'Nothing written yet'}</span></span></button>`;
  const mine = hit.filter((n) => n.own), team = hit.filter((n) => !n.own);
  return html`<div class="split ${id && cur ? 'open' : ''}"><div class="side"><header class="bar"><div class="t"><h1>Notes</h1></div><span class="grow"></span><button class="ib" aria-label="New note" title="New note" onClick=${make}><${G} n="edit" /></button></header>
      <div class="find"><${G} n="search" s=${16} /><input placeholder="Search notes" aria-label="Search notes" value=${q} onInput=${(e) => setQ(e.target.value)} /></div>
      <div class="scr">${mine.length > 0 && html`<h3>Only you</h3>${mine.map(Item)}`}${team.length > 0 && html`<h3>Team</h3>${team.map(Item)}`}${!hit.length && html`<p class="empty">${all.length ? 'No notes match.' : 'No notes yet.'}</p>`}</div></div>
    ${cur ? html`<${Note} key=${cur.id} n=${cur} />` : html`<div class="pane mid"><button class="btn pri" onClick=${make}>Write a note</button></div>`}</div>`;
}

function Note({ n }) {
  const [title, setTitle] = useState(n.title || ''), [bs, setBs] = useState(n.blocks?.length ? n.blocks : [block()]), [at, setAt] = useState('');
  const live = useRef({}), timer = useRef(), want = useRef(null), typing = useRef(false), box = useRef(), file = useRef();
  live.current = { title, bs };
  const save = () => { clearTimeout(timer.current); timer.current = null; const c = collOf(n.id); if (S[c].some((x) => x.id === n.id)) patch(c, n.id, { title: live.current.title, blocks: live.current.bs, up: now(), by: S.me }); };
  const later = () => { clearTimeout(timer.current); timer.current = setTimeout(save, 700); };
  useEffect(() => { const f = () => timer.current && save(); addEventListener('pagehide', f); return () => { removeEventListener('pagehide', f); f(); }; }, []);
  // Take in someone else's edits, but never while you are writing here.
  useEffect(() => { if (typing.current || timer.current) return; setTitle(n.title || ''); if (n.blocks?.length) setBs(n.blocks); }, [n.up]);
  useLayoutEffect(() => { if (!want.current) return; const { k, pos } = want.current; want.current = null; const el = box.current.querySelector(`[data-k="${CSS.escape(k)}"]`); if (el) { el.focus(); el.setSelectionRange(pos, pos); } });
  const fit = () => box.current?.querySelectorAll('.paper textarea').forEach(grow);
  useLayoutEffect(fit, [title, bs]);
  useEffect(() => { let w = 0; const o = new ResizeObserver(([e]) => { if (Math.abs(e.contentRect.width - w) > 1) { w = e.contentRect.width; fit(); } }); o.observe(box.current); return () => o.disconnect(); }, []);
  const set = (f) => { setBs((l) => { const o = f(l); live.current.bs = o; return o; }); later(); };
  const edit = (k, c) => set((l) => l.map((b) => (b.k === k ? { ...b, ...c } : b)));
  const input = (b, e) => {
    let x = e.target.value;
    if (b.t === 'p') for (const [re, t] of SHORT) if (re.test(x)) { want.current = { k: b.k, pos: 0 }; return edit(b.k, { t, x: x.replace(re, ''), ...(t === 'todo' && { done: false }) }); }
    if (x.includes('\n')) {
      const [first, ...rest] = x.split('\n'), more = rest.map((y) => block(b.t === 'li' || b.t === 'todo' ? b.t : 'p', y));
      want.current = { k: more[more.length - 1].k, pos: more[more.length - 1].x.length };
      return set((l) => l.flatMap((y) => (y.k === b.k ? [{ ...y, x: first }, ...more] : [y])));
    }
    edit(b.k, { x });
  };
  const key = (b, i, e) => {
    const el = e.target, start = el.selectionStart, flat = start === el.selectionEnd;
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      if (!b.x && b.t !== 'p') { want.current = { k: b.k, pos: 0 }; return edit(b.k, { t: 'p' }); }
      const nb = block(b.t === 'li' || b.t === 'todo' ? b.t : 'p', b.x.slice(el.selectionEnd)); want.current = { k: nb.k, pos: 0 };
      return set((l) => l.flatMap((y) => (y.k === b.k ? [{ ...y, x: b.x.slice(0, start) }, nb] : [y])));
    }
    if (e.key === 'Backspace' && flat && start === 0) {
      if (b.t !== 'p') { e.preventDefault(); want.current = { k: b.k, pos: 0 }; return edit(b.k, { t: 'p' }); }
      const p = bs[i - 1]; if (!p) return; e.preventDefault();
      if (p.t === 'img') return set((l) => l.filter((y) => y.k !== p.k));
      want.current = { k: p.k, pos: p.x.length }; return set((l) => l.filter((y) => y.k !== b.k).map((y) => (y.k === p.k ? { ...y, x: p.x + b.x } : y)));
    }
    const step = e.key === 'ArrowUp' && start === 0 ? -1 : e.key === 'ArrowDown' && start === b.x.length ? 1 : 0;
    if (step) { let j = i + step; while (bs[j]?.t === 'img') j += step; const to = bs[j]; if (to) { e.preventDefault(); want.current = { k: to.k, pos: step < 0 ? to.x.length : 0 }; setAt(to.k); } }
  };
  const style = (t) => { const k = at || bs[bs.length - 1].k; want.current = { k, pos: (bs.find((b) => b.k === k)?.x || '').length }; edit(k, { t, ...(t === 'todo' && { done: false }) }); };
  const onFile = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (!be().upload) return toast('Pictures can’t be added here.');
    toast('Adding your picture');
    try { const img = await be().upload(f), nb = block(); set((l) => { const i = Math.max(0, l.findIndex((y) => y.k === at)); return [...l.slice(0, i + 1), { k: newId('b'), t: 'img', x: '', img }, ...(l[i + 1] ? [] : [nb]), ...l.slice(i + 1)]; }); toast('Picture added'); } catch (x) { toast(x.friendly || 'That picture didn’t upload. Try again.'); }
  };
  const share = () => { save(); const { own, ...doc } = { ...n, title, blocks: bs, up: now() }; const from = n.own ? 'mynotes' : 'notes', to = n.own ? 'notes' : 'mynotes'; drop(from, n.id); put(to, doc); toast(n.own ? 'Shared with your team' : 'Only you can see it now'); };
  const remove = () => { clearTimeout(timer.current); timer.current = null; const { own, ...doc } = n, c = n.own ? 'mynotes' : 'notes'; drop(c, n.id); go('notes'); toast('Note deleted', 'Undo', () => put(c, { ...doc, title, blocks: bs })); };
  const mineToMove = n.own || !n.owner || n.owner === S.me || S.admin;
  const tk = n.tk && ticket(n.tk);
  return html`<div class="pane" ref=${box} onFocusIn=${() => (typing.current = true)} onFocusOut=${() => { typing.current = false; if (timer.current) save(); }}>
    <header class="bar"><button class="ib only-s" aria-label="All notes" onClick=${() => go('notes')}><${G} n="back" /></button><span class="mut nw">${n.own ? 'Edited ' : person(n.by).first + ', '}${when(n.up)}</span><span class="grow"></span>
      <${Pop} cls="chip" align="end" label="Ticket" button=${html`<${G} n="link" s=${16} />${tk ? tk.no : 'Link a ticket'}`}>${(close) => html`<ul class="scr">${tk && html`<li><button class="mi" onClick=${() => go(tk.id)}>Open ${tk.title}</button></li><li><button class="mi" onClick=${() => { patch(collOf(n.id), n.id, { tk: '' }); close(); }}>Remove link</button></li>`}${!tk && S.tickets.map((t) => html`<li key=${t.id}><button class="mi" onClick=${() => { patch(collOf(n.id), n.id, { tk: t.id }); close(); }}>${t.title}</button></li>`)}</ul>`}<//>
      ${mineToMove && html`<label class="chip lbl">Team can see<${Switch} on=${!n.own} label="Share with team" onClick=${share} /></label>`}
      <${Pop} cls="ib" label="More" align="end" button=${html`<b class="more">···</b>`}><ul><li><button class="mi red" onClick=${remove}>Delete note</button></li></ul><//></header>
    <div class="body"><div class="paper"><textarea rows="1" class="n-title" aria-label="Title" placeholder="Title" value=${title} onInput=${(e) => { setTitle(e.target.value.replace(/\n/g, ' ')); live.current.title = e.target.value; later(); }} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); want.current = { k: bs[0].k, pos: 0 }; setAt(bs[0].k + ' '); } }}></textarea>
      ${bs.map((b, i) => (b.t === 'img'
        ? html`<figure key=${b.k} class="b-img">${safeImg(b.img) && html`<img src=${safeImg(b.img)} alt="" />`}<button class="ib" aria-label="Remove picture" onClick=${() => set((l) => l.filter((y) => y.k !== b.k))}><${G} n="x" s=${15} /></button></figure>`
        : html`<div key=${b.k} class="b b-${b.t} ${b.done ? 'done' : ''}">${b.t === 'li' && html`<i class="dot"></i>`}${b.t === 'todo' && html`<${Check} on=${b.done} label=${b.x || 'To-do'} onClick=${() => edit(b.k, { done: !b.done })} />`}
            <textarea data-k=${b.k} rows="1" aria-label=${{ p: 'Text', h: 'Heading', li: 'Bullet', todo: 'To-do', q: 'Quote' }[b.t]} placeholder=${bs.length === 1 && !b.x ? 'Start writing' : at === b.k && b.t !== 'p' ? { h: 'Heading', li: 'Bullet', todo: 'To-do', q: 'Quote' }[b.t] : ''} value=${b.x} onFocus=${() => setAt(b.k)} onInput=${(e) => input(b, e)} onKeyDown=${(e) => key(b, i, e)}></textarea>
            ${b.t === 'todo' && b.x && html`<span class="b-act"><button class="btn sml" onClick=${() => { addTask(b.x); toast('Added to my tasks', 'Open', () => go('tasks')); }}>Task</button><button class="btn sml" onClick=${() => compose({ title: b.x })}>Ticket</button></span>`}</div>`))}
      <button class="tail" aria-label="Write at the end" tabindex="-1" onClick=${() => { const l = bs[bs.length - 1]; if (l.t !== 'img' && !l.x) { want.current = { k: l.k, pos: 0 }; setAt(l.k); } else { const nb = block(); want.current = { k: nb.k, pos: 0 }; set((x) => [...x, nb]); } }}></button></div></div>
    <div class="fmt" role="toolbar" aria-label="Style">${STYLES.map(([t, name, icon]) => html`<button key=${t} class="ib ${bs.find((b) => b.k === at)?.t === t ? 'on' : ''}" aria-label=${name} title=${name} onMouseDown=${(e) => e.preventDefault()} onClick=${() => style(t)}><${G} n=${icon} /></button>`)}<button class="ib" aria-label="Picture" title="Picture" onClick=${() => file.current.click()}><${G} n="pic" /></button><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="vh" tabindex="-1" aria-hidden="true" ref=${file} onChange=${onFile} /></div></div>`;
}
