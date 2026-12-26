import { html, useState, useRef } from '../preact-htm.js';
import { S, STAGES, stageOf, patch, put, drop, cover, roundsOf, decisions, roundWord, removeTicket, person, longDay } from '../store.js';
import { G, Av, Bar, Ring, Tags, TagPick, WhoPick, StagePick, Seg, Pic, Pop, Edit, AddLine, Check, Switch, Icon, Stack, Tag, toast } from '../ui.js';
import { go, compose } from '../nav.js';
import { NextRound } from './review.js';

let kept = { view: 'board', tag: '', who: '' };
export function Tickets() {
  const [f, setF] = useState(kept), [over, setOver] = useState(''), drag = useRef('');
  const set = (c) => setF((kept = { ...f, ...c }));
  const list = S.tickets.filter((t) => (!f.tag || (t.tags || []).includes(f.tag)) && (!f.who || person(t.who).id === f.who)).sort((a, b) => (a.at < b.at ? 1 : -1));
  const tag = S.tags.find((t) => t.id === f.tag);
  const move = (id, stage) => { const t = S.tickets.find((x) => x.id === id); if (!t || t.stage === stage) return; patch('tickets', id, { stage }); toast(`${t.title} moved to ${stageOf(stage).name}`, 'Undo', () => patch('tickets', id, { stage: t.stage })); };
  const Card = (t) => html`<div class="card" role="link" tabindex="0" key=${t.id} draggable="true" onKeyDown=${(e) => e.key === 'Enter' && go(t.id)} onClick=${() => go(t.id)}
    onDragStart=${(e) => { drag.current = t.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.no); }} onDragEnd=${() => setOver('')}>
    ${cover(t) && html`<${Pic} r=${cover(t)} phone=${t.phone} />`}<b>${t.title}</b><${Tags} ids=${t.tags} /><span class="foot"><span class="mut nw">${t.no}</span><${Stack} t=${t} /><span class="grow"></span>${t.tom && html`<span title=${'In Tomato' + (t.tom !== 'TOM' ? ' as ' + t.tom : '')}><${Icon} n="tomato" s=${20} /></span>`}<${Av} who=${t.who} s=${22} /></span></div>`;
  return html`<${Bar} title="Tickets">
      <${WhoPick} any cls=${f.who ? 'chip' : 'chip ico'} value=${f.who} onChange=${(who) => set({ who })} />
      <${Pop} cls=${tag ? 'chip' : 'chip ico'} label=${'Tag: ' + (tag?.name || 'Any')} button=${tag ? html`<${Tag} t=${tag} />` : html`<${G} n="tag" s=${16} />Any tag`}>${(close) => html`<ul><li><button class="mi" onClick=${() => { set({ tag: '' }); close(); }}>Any tag</button></li>${S.tags.map((t) => html`<li key=${t.id}><button class="mi" onClick=${() => { set({ tag: t.id }); close(); }}><${Tag} t=${t} /></button></li>`)}</ul>`}<//>
      <${Seg} label="View" value=${f.view} options=${[['board', 'Board', 'board'], ['list', 'List', 'list']]} onChange=${(view) => set({ view })} />
      <button class="btn pri" onClick=${() => compose({})}>New ticket</button><//>
    <div class="body">${f.view === 'board'
      ? html`<div class="board">${STAGES.map((s) => { const l = list.filter((t) => t.stage === s.id); return html`<section key=${s.id} class="col ${over === s.id ? 'over' : ''}" aria-label=${s.name} onDragOver=${(e) => { e.preventDefault(); if (over !== s.id) setOver(s.id); }} onDrop=${(e) => { e.preventDefault(); setOver(''); move(drag.current, s.id); }}>
          <header><${Ring} stage=${s.id} /><b>${s.name}</b><span class="mut">${l.length || ''}</span><span class="grow"></span><button class="ib" aria-label=${'New ticket in ' + s.name} onClick=${() => compose({ stage: s.id })}><${G} n="plus" s=${16} /></button></header>${l.map(Card)}</section>`; })}</div>`
      : html`<div class="rows">${STAGES.map((s) => { const l = list.filter((t) => t.stage === s.id); return l.length > 0 && html`<section key=${s.id}><header><${Ring} stage=${s.id} /><b>${s.name}</b><span class="mut">${l.length}</span></header>${l.map((t) => html`<button class="line" key=${t.id} onClick=${() => go(t.id)}><span class="mut no">${t.no}</span><span class="mini"><${Pic} r=${cover(t)} phone=${t.phone} /></span><b class="grow">${t.title}</b><${Tags} ids=${t.tags} /><span class="rd"><${Stack} t=${t} /></span><${Av} who=${t.who} s=${22} /></button>`)}</section>`; })}</div>`}
      ${!list.length && f.view === 'list' && html`<p class="empty pad">${S.tickets.length ? 'No tickets match.' : 'No tickets yet. Make the first one.'}</p>`}</div>`;
}

export function Ticket({ t }) {
  const rs = roundsOf(t.id), ds = decisions().filter((d) => d.t.id === t.id), [next, setNext] = useState(false), save = (c) => patch('tickets', t.id, c);
  const notes = [...S.notes, ...S.mynotes].filter((n) => n.tk === t.id);
  const remove = () => { const undo = removeTicket(t); go('tickets'); toast(`${t.no} deleted`, 'Undo', undo); };
  return html`<${Bar} title=${t.no} back=${() => go('tickets')}>${rs.length > 0 && html`<button class="btn pri" onClick=${() => go(`${t.id}~${rs.length}`)}>Open review</button>`}
      <${Pop} cls="ib" label="More" align="end" button=${html`<b class="more">···</b>`}><ul><li><button class="mi red" onClick=${remove}>Delete ticket</button></li></ul><//><//>
    <div class="body"><div class="tk"><div class="main-c">
        <${Edit} cls="h-title" label="Title" value=${t.title} onSave=${(title) => save({ title })} />
        <${Edit} multi cls="lead" label="Brief" placeholder="What is this for, and what would make it great?" value=${t.brief} onSave=${(brief) => save({ brief })} />
        <section><h2>Rounds</h2><div class="rounds">${rs.map((r, i) => html`<button key=${r.id} class="rnd" onClick=${() => go(`${t.id}~${i + 1}`)}><${Pic} r=${r} phone=${t.phone} /><b>Round ${i + 1}</b><span class="mut">${roundWord(r, i === rs.length - 1)}</span></button>`)}
          <button class="rnd new" onClick=${() => setNext(true)}><span class="pic"><${G} n="plus" s=${22} /></span><b>${rs.length ? 'Next round' : 'First round'}</b></button></div></section>
        ${ds.length > 0 && html`<section><h2>What was decided, and why</h2><ol class="why">${ds.map((d) => html`<li key=${d.r.id}><button onClick=${() => go(`${t.id}~${d.n}`)}><span class="mut">Round ${d.n}</span><span><b>${d.r.dec}</b>${d.r.why && html`<span class="mut">${d.r.why}</span>`}</span></button></li>`)}</ol></section>`}
        <section><h2>Before hand-off</h2><ul class="list">${(t.open || []).map((o, k) => html`<li key=${k}><${Check} on=${o.done} label=${o.text} onClick=${() => save((c) => ({ open: c.open.map((x, j) => (j === k ? { ...x, done: !x.done } : x)) }))} /><span class="grow ${o.done ? 'done-t' : ''}">${o.text}</span><button class="ib act" aria-label=${'Remove ' + o.text} onClick=${() => save((c) => ({ open: c.open.filter((_, j) => j !== k) }))}><${G} n="x" s=${15} /></button></li>`)}</ul>
          <${AddLine} placeholder="Add something to settle first" onAdd=${(text) => save((c) => ({ open: [...(c.open || []), { text, done: false }] }))} /></section></div>
      <aside class="props"><div><span>Stage</span><${StagePick} cls="chip flat" value=${t.stage} onChange=${(stage) => save({ stage })} /></div>
        <div><span>Designer</span><${WhoPick} cls="chip flat" value=${t.who} onChange=${(who) => save({ who })} /></div>
        <div><span>Tags</span><${TagPick} cls="chip flat" ids=${t.tags || []} onChange=${(tags) => save({ tags })} /></div>
        <div><span>Tomato</span><span class="tom"><${Switch} on=${t.tom} label="Show in Tomato" onClick=${() => save({ tom: t.tom ? '' : 'TOM' })} />${t.tom ? html`<span>${t.tom === 'TOM' ? 'To be added' : t.tom}<br /><span class="mut">${t.tomState || stageOf(t.stage).tomato}</span></span>` : html`<span class="mut">Design only</span>`}</span></div>
        ${notes.length > 0 && html`<div><span>Notes</span><span class="nl">${notes.map((n) => html`<a key=${n.id} href=${'#notes/' + n.id}>${n.title || 'Untitled'}</a>`)}</span></div>`}
        ${t.at && html`<div><span>Started</span><span class="v">${longDay(t.at)}</span></div>`}</aside></div></div>
    ${next && html`<${NextRound} t=${t} onClose=${() => setNext(false)} />`}`;
}
